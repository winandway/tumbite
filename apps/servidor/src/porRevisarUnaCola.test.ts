import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS, papelVence } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';

/**
 * C-POR-REVISAR-UNA-COLA (17 dic 2026, caso Angel Aguiar VE-VAL-000208) — todos los países.
 *
 * Angel subió la foto de la placa y la del frente de su moto. Su moto ya estaba aprobada, y la cola
 * «Por revisar» solo miraba los vehículos «en revisión» y los papeles de la persona: dos días después
 * seguían en «pendiente» y nadie las vio hasta que él escribió un correo. Richard: «la verificación debe
 * entrar por un solo lado… todo por revisar».
 *
 * Regla: todo documento subido y sin revisar, de la persona o de su vehículo (también si ya está
 * aprobado, o si la persona nunca envió su identidad), entra en «Documentos por revisar», lo cuenta el
 * número del menú y la persona sigue ahí mientras le quede uno.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  /** Un conductor con su moto ya APROBADA (como Angel el 15 de dic), sin fila de verificación de identidad. */
  const angel = async (nombre: string) => {
    const rep = await m.cuenta('repartidor', nombre);
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 0 WHERE id = ?').bind(rep.id).run();
    const v = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2023,
      color: 'Negro',
      placa: `AP${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`,
      placaEstado: 'FL',
    });
    const id = v.datos.id as string;
    for (const t of ['registro', 'seguro'])
      await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=${t}`, rep.token);
    const lista = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision&cuentas=reales');
    const docs = lista.datos.vehiculos.find((x: { id: string }) => x.id === id).documentos as {
      id: string;
    }[];
    for (const d of docs)
      await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    expect(
      (await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
    return {
      rep,
      id,
      subir: (tipo: string) =>
        subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=${tipo}`, rep.token),
    };
  };
  // C-DOS-BANDEJAS (17 dic 2026): lo que espera al equipo se reparte en dos bandejas, «Cuentas nuevas» y
  // «Documentos por revisar», sin nadie en las dos. Esta prueba trata de LA COLA entera (cualquiera de las dos).
  const cola = async (extra = '') => {
    const pide = async (estado: string) => {
      const r = await equipo('GET', `/datos/admin/kyc?estado=${estado}&cuentas=reales${extra}`);
      expect(r.estado).toBe(200);
      return r.datos as {
        solicitudes: { id: string; porDecidir?: string[]; subido?: { que: string } | null }[];
        totales: Record<string, number> | null;
      };
    };
    const [n, d] = [await pide('cuentas_nuevas'), await pide('por_revisar')];
    return {
      solicitudes: [...n.solicitudes, ...d.solicitudes],
      totales: {
        por_revisar: Number(n.totales?.cuentas_nuevas ?? 0) + Number(n.totales?.por_revisar ?? 0),
      } as Record<string, number> | null,
    };
  };
  const menu = async () => {
    const r = await equipo('GET', '/datos/panel/avisos');
    return (
      (r.datos.menu as { clave: string; cantidad: number }[]).find(
        (x) => x.clave === 'verifications',
      )?.cantidad ?? 0
    );
  };
  return { m, equipo, angel, cola, menu };
}

describe('C-POR-REVISAR-UNA-COLA: el caso de Angel Aguiar', () => {
  it('la foto del frente y la de la placa de una moto YA aprobada entran a «Por revisar», cuentan en el menú y la persona sigue mientras le quede una', async () => {
    const s = await escenario();
    const c = await s.angel('Angel Aguiar');
    // Antes de subir las fotos nuevas: la moto está aprobada y no hay nada por revisar de él.
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
    const menuAntes = await s.menu();

    // Sube la foto del frente y la de la placa (la moto sigue aprobada).
    expect((await c.subir('foto_frente')).estado).toBe(201);
    expect((await c.subir('foto_placa')).estado).toBe(201);

    // 1. Sale en «Por revisar», con la etiqueta de lo que espera (su vehículo y sus fotos).
    const q = await s.cola();
    const fila = q.solicitudes.find((x) => x.id === c.rep.id);
    expect(fila, 'Angel debe estar en la cola «Por revisar»').toBeTruthy();
    expect(fila?.porDecidir).toEqual(['vehiculo']);
    expect(fila?.subido?.que).toMatch(/^doc_vehiculo:foto_(frente|placa)$/);
    // 2. La cuenta de la pestaña y el número del menú lo cuentan (una persona, no dos fotos).
    expect(q.totales?.por_revisar).toBeGreaterThanOrEqual(1);
    expect(await s.menu()).toBe(menuAntes + 1);

    // 3. Aprueba UNA foto: la persona sigue en la cola (le queda la otra).
    const { results: docs } = await s.m.DB.prepare(
      'SELECT id, tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ?',
    )
      .bind(c.id)
      .all<{ id: string; tipo: string; estado: string }>();
    const pendientes = docs.filter((d) => d.estado === 'pendiente');
    expect(pendientes.map((d) => d.tipo).sort()).toEqual(['foto_frente', 'foto_placa']);
    // Una foto no lleva «vence»: se aprueba sin fecha.
    await s.equipo('PUT', `/datos/admin/vehiculos/${c.id}/documentos/${pendientes[0]!.id}`, {
      estado: 'aprobado',
    });
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(true);
    expect(await s.menu()).toBe(menuAntes + 1);

    // 4. Aprueba la otra: sale de la cola y el número vuelve a lo de antes.
    await s.equipo('PUT', `/datos/admin/vehiculos/${c.id}/documentos/${pendientes[1]!.id}`, {
      estado: 'aprobado',
    });
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
    expect(await s.menu()).toBe(menuAntes);
  });

  it('un papel que vuelve a subir tras aprobarse (el seguro) también entra, y un vehículo retirado no', async () => {
    const s = await escenario();
    const c = await s.angel('Conductora Seguro Nuevo');
    expect((await c.subir('seguro')).estado).toBe(201);
    const q = await s.cola();
    expect(q.solicitudes.find((x) => x.id === c.rep.id)?.subido?.que).toBe('doc_vehiculo:seguro');
    // Si retira el vehículo, lo que quedó pendiente ya no espera a nadie.
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'retirado' WHERE id = ?").bind(c.id).run();
    expect((await s.cola()).solicitudes.some((x) => x.id === c.rep.id)).toBe(false);
  });

  it('«Vence el» solo se pide en los papeles que vencen, nunca en una foto', () => {
    for (const foto of ['foto_frente', 'foto_placa', 'foto_lado', 'foto_interior', 'registro'])
      expect(papelVence(foto), foto).toBe(false);
    for (const papel of [
      'seguro',
      'inspeccion',
      'licencia_moto',
      'licencia_conducir',
      'permiso_sanitario',
    ])
      expect(papelVence(papel), papel).toBe(true);
  });
});
