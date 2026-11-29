import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { abrirCaracas } from '../pruebas/motoVe';
import { olvidarSegundoFactor } from '../segundoFactor';

/**
 * C-FICHA-VEHICULO-EQUIPO y C-FICHA-CARGAR-SALDO (29 nov 2026, prueba piloto, P3) — todos los países.
 * Desde la ficha del conductor el equipo corrige los datos de su moto, sube o cambia sus fotos (quedan
 * aprobadas por quien las subió; la anterior queda reemplazada) y la ficha trae lo que hace falta para
 * «Cargar saldo» (moneda y tope). Todo con su auditoría y solo para el equipo.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

afterEach(() => olvidarSegundoFactor());

let n = 0;
function forma() {
  n += 1;
  const f = new FormData();
  const campos: Record<string, string> = {
    nombre: 'Carlos Ejemplo Pérez',
    telefono: `0414${String(7654320 + n).padStart(7, '0')}`,
    zonaId: CCS.id,
    fechaNacimiento: '1995-04-12',
    cedula: `V${21123450 + n}`,
    marca: 'Motos Ejemplo',
    modelo: 'M150',
    color: 'Azul',
    anio: '2023',
    placa: `AC${n}D45E`,
    consentimiento: 'si',
  };
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  for (const foto of ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'])
    f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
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
  const r = await m.crudo('/datos/admin/kyc/alta-conductor', {
    method: 'POST',
    headers: { authorization: `Bearer ${e.admin.token}` },
    body: forma(),
  });
  const alta = (await r.json()) as Record<string, any>;
  expect(r.status, JSON.stringify(alta)).toBe(201);
  const id = alta.id as string;
  const veh = await m.DB.prepare('SELECT id FROM vehiculos WHERE conductor_id = ?')
    .bind(id)
    .first<{ id: string }>();
  const subir = (tipo: string, token = e.admin.token, bytes: Uint8Array = JPEG) =>
    Promise.resolve(
      m.crudo(`/datos/admin/vehiculos/${veh!.id}/fotos?tipo=${tipo}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
        body: bytes,
      }),
    ).then(async (x: Response) => ({
      estado: x.status,
      datos: (await x.json()) as Record<string, any>,
    }));
  return { ...e, alta, id, vehiculoId: veh!.id, subir };
}

describe('C-FICHA-VEHICULO-EQUIPO: el equipo corrige el vehículo y sus fotos desde la ficha', () => {
  it('corrige marca, color y placa, con auditoría; la placa mala o repetida se rechaza', async () => {
    const s = await escenario();
    const cambiar = (cuerpo: Record<string, unknown>) =>
      s.m.llamar('PUT', `/datos/admin/vehiculos/${s.vehiculoId}/datos`, cuerpo, s.admin.token);
    const r = await cambiar({
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2022,
      color: 'Rojo',
      placa: 'ab9x87y',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const v = await s.m.DB.prepare('SELECT marca, color, placa, anio FROM vehiculos WHERE id = ?')
      .bind(s.vehiculoId)
      .first<Record<string, unknown>>();
    expect(v).toMatchObject({ marca: 'Motos Divoox', color: 'Rojo', placa: 'AB9X87Y', anio: 2022 });
    const a = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'vehiculo.datos_equipo' AND objeto = ?",
    )
      .bind(`vehiculo:${s.vehiculoId}`)
      .first<{ n: number }>();
    expect(Number(a?.n)).toBe(1);
    expect(
      (await cambiar({ marca: 'Motos Divoox', color: 'Rojo', placa: '1' })).estado,
    ).toBeGreaterThanOrEqual(400);
    // Otra cuenta con otra moto: no puede quedarse con la misma placa.
    const otra = await escenarioOtro(s);
    const rep = await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${otra}/datos`,
      { marca: 'Motos Divoox', color: 'Rojo', placa: 'AB9X87Y' },
      s.admin.token,
    );
    expect(rep.estado).toBe(409);
  });

  it('la foto que sube el equipo queda aprobada por quien la subió y la anterior, reemplazada', async () => {
    const s = await escenario();
    const antes = await s.m.DB.prepare(
      "SELECT id FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo = 'registro' AND estado = 'aprobado'",
    )
      .bind(s.vehiculoId)
      .first<{ id: string }>();
    const r = await s.subir('registro');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const filas = await s.m.DB.prepare(
      "SELECT id, estado, revisado_por FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo = 'registro'",
    )
      .bind(s.vehiculoId)
      .all<{ id: string; estado: string; revisado_por: string }>();
    expect(filas.results.find((f) => f.id === antes?.id)?.estado).toBe('reemplazado');
    expect(filas.results.find((f) => f.id === r.datos.id)).toMatchObject({
      estado: 'aprobado',
      revisado_por: s.admin.id,
    });
    const seguro = await s.subir('seguro');
    expect(seguro.estado).toBe(201);
    const c = await s.m.DB.prepare(
      "SELECT estado FROM cumplimientos WHERE conductor_id = ? AND requisito = 'seguro_vehiculo'",
    )
      .bind(s.id)
      .first<{ estado: string }>();
    expect(c?.estado).toBe('aprobado');
    // Un archivo que no es foto ni PDF se rechaza.
    expect((await s.subir('foto_frente', s.admin.token, new Uint8Array([1, 2, 3, 4]))).estado).toBe(
      415,
    );
  });

  it('la ficha trae las fotos de cada vehículo y lo que hace falta para «Cargar saldo»', async () => {
    const s = await escenario();
    expect(s.alta.saldo).toMatchObject({ moneda: expect.any(String) });
    expect(s.alta.saldo.cargaMaxima).toBeGreaterThan(0);
    const f = await s.m.llamar(
      'GET',
      `/datos/admin/repartidores/${s.id}`,
      undefined,
      s.admin.token,
    );
    expect(f.estado).toBe(200);
    const r = f.datos.repartidor;
    expect(r.saldoPrepago.cargaMaxima).toBe(s.alta.saldo.cargaMaxima);
    expect(r.saldoPrepago.pais).toBe('VE');
    const tipos = (r.documentosVehiculo as { tipo: string; vehiculoId: string }[])
      .filter((d) => d.vehiculoId === s.vehiculoId)
      .map((d) => d.tipo)
      .sort();
    expect(tipos).toEqual(['foto_frente', 'foto_placa', 'registro']);
  });

  it('un conductor no puede tocar el vehículo desde estas rutas', async () => {
    const s = await escenario();
    const rep = await s.m.cuenta('repartidor', 'Otro Conductor');
    expect((await s.subir('registro', rep.token)).estado).toBe(403);
    const r = await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${s.vehiculoId}/datos`,
      { marca: 'Motos Divoox', color: 'Rojo', placa: 'AB9X87Y' },
      rep.token,
    );
    expect(r.estado).toBe(403);
  });
});

/** Una segunda cuenta con su moto (para la placa repetida). */
async function escenarioOtro(s: Awaited<ReturnType<typeof escenario>>) {
  const r = await s.m.crudo('/datos/admin/kyc/alta-conductor', {
    method: 'POST',
    headers: { authorization: `Bearer ${s.admin.token}` },
    body: forma(),
  });
  const j = (await r.json()) as { id: string };
  const v = await s.m.DB.prepare('SELECT id FROM vehiculos WHERE conductor_id = ?')
    .bind(j.id)
    .first<{ id: string }>();
  return v!.id;
}
