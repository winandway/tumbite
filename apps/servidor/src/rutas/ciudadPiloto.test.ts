import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { abrirCaracas } from '../pruebas/motoVe';
import { olvidarSegundoFactor } from '../segundoFactor';
import { DISPARADOR_APROBAR_VEHICULO } from '../esquemaPlazo';

/**
 * C-CIUDAD-PILOTO (29 nov 2026, prueba piloto de Richard) — por ciudad. En una ciudad en modo piloto,
 * dentro del plazo de papeles, el equipo registra al conductor con la cédula, la cara y la moto con su
 * placa: sin el título ni la póliza. Fuera del modo piloto, o con el plazo vencido, lo de siempre.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

afterEach(() => olvidarSegundoFactor());

let n = 0;
function forma(conTitulo: boolean) {
  n += 1;
  const f = new FormData();
  const campos: Record<string, string> = {
    nombre: 'Carlos Ejemplo Pérez',
    telefono: `0424${String(1234560 + n).padStart(7, '0')}`,
    zonaId: CCS.id,
    fechaNacimiento: '1995-04-12',
    cedula: `V${20123450 + n}`,
    marca: 'Motos Ejemplo',
    modelo: 'M150',
    color: 'Azul',
    anio: '2023',
    placa: `AB${n}C23D`,
    consentimiento: 'si',
  };
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  const fotos = [
    'doc_frente',
    'cara',
    'moto_frente',
    'moto_placa',
    ...(conTitulo ? ['registro'] : []),
  ];
  for (const foto of fotos) f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
  return f;
}

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const e = {
    m,
    admin: await m.cuenta('admin', 'Soporte Divoox'),
    cliente: await m.cuenta('cliente', 'Pasajero Caracas'),
  };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const alta = async (f: FormData) => {
    const r = await m.crudo('/datos/admin/kyc/alta-conductor', {
      method: 'POST',
      headers: { authorization: `Bearer ${e.admin.token}` },
      body: f,
    });
    return { estado: r.status, datos: (await r.json()) as Record<string, any> };
  };
  const piloto = (activo: boolean, motivo = 'Prueba piloto con el equipo') =>
    m.llamar(
      'PUT',
      `/datos/admin/viajes/ciudades/${CCS.id}/piloto`,
      { activo, motivo },
      e.admin.token,
    );
  const moto = (id: string) =>
    m.DB.prepare('SELECT estado FROM vehiculos WHERE conductor_id = ?')
      .bind(id)
      .first<{ estado: string }>();
  return { ...e, alta, piloto, moto };
}

describe('C-CIUDAD-PILOTO: la moto sin título en una ciudad piloto, dentro del plazo', () => {
  it('fuera del modo piloto el alta pide el título', async () => {
    const s = await escenario();
    const r = await s.alta(forma(false));
    expect(r.estado).toBe(422);
    expect(r.datos.campo).toBe('registro');
  });

  it('en modo piloto: la cuenta y la moto quedan aprobadas sin título ni póliza, con auditoría', async () => {
    const s = await escenario();
    const p = await s.piloto(true);
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    expect(p.datos.piloto).toMatchObject({ zonaId: CCS.id, tituloOpcional: true });
    const lista = await s.m.llamar('GET', '/datos/admin/ciudades/piloto', undefined, s.admin.token);
    expect(lista.datos.ciudades.map((c: { zonaId: string }) => c.zonaId)).toEqual([CCS.id]);
    const r = await s.alta(forma(false));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.vehiculo).toEqual({ estado: 'aprobado' });
    expect((await s.moto(r.datos.id))?.estado).toBe('aprobado');
    const a = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'ciudad.piloto_encender' AND objeto = ?",
    )
      .bind(`zona:${CCS.id}`)
      .first<{ n: number }>();
    expect(Number(a?.n)).toBe(1);
  });

  it('al apagar el modo piloto vuelve a pedir el título', async () => {
    const s = await escenario();
    await s.piloto(true);
    expect((await s.piloto(false, 'Termina la prueba')).estado).toBe(200);
    expect((await s.alta(forma(false))).estado).toBe(422);
  });

  it('la base no aprueba la moto sin papeles si el plazo ya venció, aunque la ciudad sea piloto', async () => {
    const s = await escenario();
    await s.piloto(true);
    const r = await s.alta(forma(false));
    const id = r.datos.id as string;
    // Una segunda moto suya, en revisión y sin papeles.
    const v = { id: `veh-piloto-${id}` };
    await s.m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, anio, color, placa, placa_estado) VALUES (?, ?, 'moto', 'Motos Ejemplo', 2023, 'Rojo', 'ZZ9Z99Z', '')",
    )
      .bind(v.id, id)
      .run();
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?")
      .bind(v.id)
      .run();
    // Dentro del plazo, en la ciudad piloto, la base la deja aprobar sin papeles.
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(v.id).run();
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'retirado' WHERE id = ?").bind(v.id).run();
    const w = { id: `veh-piloto-2-${id}` };
    await s.m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, anio, color, placa, placa_estado) VALUES (?, ?, 'moto', 'Motos Ejemplo', 2023, 'Rojo', 'ZZ8Z88Z', '')",
    )
      .bind(w.id, id)
      .run();
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?")
      .bind(w.id)
      .run();
    await s.m.DB.prepare(
      "UPDATE plazo_papeles SET vence_en = '2000-01-01 00:00:00' WHERE conductor_id = ?",
    )
      .bind(id)
      .run();
    await expect(
      s.m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(w.id).run(),
    ).rejects.toThrow(/vehiculo_sin_documentos_aprobados/);
  });

  it('el motivo es obligatorio y el disparador conoce la ciudad piloto', async () => {
    const s = await escenario();
    expect((await s.piloto(true, '')).estado).toBe(400);
    expect(DISPARADOR_APROBAR_VEHICULO).toContain('ciudades_piloto');
  });
});
