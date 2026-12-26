import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { sentencias } from './migraciones/sentencias';
import {
  MOTIVO_REGALO_ARRANQUE,
  cargarSaldoConductor,
  esMotivoRegaloArranque,
  guardarRegaloConductorNuevo,
} from './saldoConductores';
import { regalosTodasAtrasados } from './regaloTodas';

/**
 * C-BONO-UNA-VEZ (2 dic 2026, Richard: «esto no debería pasar con nadie»). Trece conductores de
 * Tucaní y El Vigía quedaron con 10 USD: el equipo les dio a mano el «Regalo de arranque» y después la
 * entrega del regalo para todas las cuentas les dio otro. El bono de bienvenida es UNO por conductor,
 * por cualquier camino, y lo cuida la base.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente0 = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente: cliente0 })).estado).toBe(201);
  const r = await m.cuenta('repartidor', 'Elena Ejemplo');
  await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
    .bind(CCS.id, r.id)
    .run();
  await m.DB.prepare('UPDATE usuarios SET zona_id = ?, es_prueba = 0 WHERE id = ?')
    .bind(CCS.id, r.id)
    .run();
  const bonos = async () =>
    (await m.DB.prepare(
      "SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS s FROM cargas_saldo_conductor WHERE conductor_id = ? AND (tipo = 'regalo_nuevo' OR motivo = 'Regalo de arranque')",
    )
      .bind(r.id)
      .first<{ n: number; s: number }>()) ?? { n: 0, s: 0 };
  return { m, admin, conductor: r, bonos };
}

describe('C-BONO-UNA-VEZ: un solo bono de bienvenida por conductor', () => {
  it('el «Regalo de arranque» dado a mano cuenta como el bono: la entrega para todas no da otro', async () => {
    const e = await escenario();
    await cargarSaldoConductor(e.m.DB, {
      conductorId: e.conductor.id,
      monto: 500,
      motivo: MOTIVO_REGALO_ARRANQUE,
      comprobante: '',
      autorId: e.admin.id,
    });
    await e.m.llamar(
      'PUT',
      '/datos/admin/regalo-todas',
      { activo: true, presupuesto: 100000 },
      e.admin.token,
    );
    await regalosTodasAtrasados(undefined, e.m.DB);
    expect(await e.bonos()).toEqual({ n: 1, s: 500 });
  });

  it('un segundo «Regalo de arranque» a mano se rechaza y no toca el saldo', async () => {
    const e = await escenario();
    const una = () =>
      cargarSaldoConductor(e.m.DB, {
        conductorId: e.conductor.id,
        monto: 500,
        motivo: MOTIVO_REGALO_ARRANQUE,
        comprobante: '',
        autorId: e.admin.id,
      });
    await una();
    await expect(una()).rejects.toThrow(/ya recibió su bono de bienvenida/);
    expect(await e.bonos()).toEqual({ n: 1, s: 500 });
    const libro = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
    )
      .bind(e.conductor.id)
      .first<{ n: number }>();
    expect(libro?.n).toBe(1);
  });

  it('en inglés («Starter gift») también es el bono: el segundo se rechaza', async () => {
    const e = await escenario();
    const una = (motivo: string) =>
      cargarSaldoConductor(e.m.DB, {
        conductorId: e.conductor.id,
        monto: 500,
        motivo,
        comprobante: '',
        autorId: e.admin.id,
      });
    await una(MOTIVO_REGALO_ARRANQUE);
    await expect(una('Starter gift')).rejects.toThrow(/ya recibió su bono de bienvenida/);
    await expect(una('  starter GIFT ')).rejects.toThrow(/ya recibió su bono de bienvenida/);
  });

  it('el motivo del bono de cada idioma del panel lo reconoce el servidor', () => {
    const panel = readFileSync(
      join(__dirname, '../../panel/src/panel/SuperSaldoConductores.tsx'),
      'utf8',
    );
    // C-FIADO-RECIBO: los motivos pasaron a una lista fija con su clave; el del bono es «arranque».
    const primeros = [...panel.matchAll(/\barranque:\s*'([^']+)'/g)].map((x) => x[1] ?? '');
    expect(primeros.length).toBeGreaterThanOrEqual(2);
    for (const m of primeros) expect(esMotivoRegaloArranque(m), m).toBe(true);
  });

  it('una carga a mano con otro motivo sigue siendo carga del equipo (no es el bono)', async () => {
    const e = await escenario();
    await cargarSaldoConductor(e.m.DB, {
      conductorId: e.conductor.id,
      monto: 500,
      motivo: 'Pagó por pago móvil',
      comprobante: 'REF123',
      autorId: e.admin.id,
    });
    expect(await e.bonos()).toEqual({ n: 0, s: 0 });
  });

  it('el arranque dado a mano ANTES de esta regla pasa a contar como bono al publicar (sin mover dinero)', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      "INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, autor_id) VALUES ('viejo', ?, ?, 'VE', 'USD', 500, 'manual', 'Regalo de arranque', ?)",
    )
      .bind(e.conductor.id, CCS.id, e.admin.id)
      .run();
    const esquema = readFileSync(join(__dirname, '..', '..', '..', 'schema.sql'), 'utf8');
    const inicio = esquema.indexOf('-- C-BONO-UNA-VEZ');
    const bloque = esquema.slice(inicio, esquema.indexOf('-- C-EQUIPO-GERENTE-DIRECTO'));
    const sql = sentencias(bloque);
    expect(sql).toHaveLength(1);
    for (let vuelta = 0; vuelta < 2; vuelta++) for (const q of sql) await e.m.DB.prepare(q).run();
    const fila = await e.m.DB.prepare(
      "SELECT tipo FROM cargas_saldo_conductor WHERE id = 'viejo'",
    ).first<{ tipo: string }>();
    expect(fila?.tipo).toBe('regalo_nuevo');
    await e.m.llamar(
      'PUT',
      '/datos/admin/regalo-todas',
      { activo: true, presupuesto: 100000 },
      e.admin.token,
    );
    await regalosTodasAtrasados(undefined, e.m.DB);
    expect(await e.bonos()).toEqual({ n: 1, s: 500 });
  });

  it('C-BONO-TOPE-DIARIO: el regalo de arranque de una ciudad acepta 300 USD al día y un presupuesto sin el techo viejo de 300 USD', async () => {
    const e = await escenario();
    await guardarRegaloConductorNuevo(e.m.DB, {
      zonaId: CCS.id,
      monto: 500,
      presupuesto: 100_000,
      topeDiario: 30_000,
      activo: true,
      autorId: e.admin.id,
    });
    const r = await e.m.DB.prepare(
      'SELECT presupuesto, tope_diario FROM regalo_conductor_nuevo WHERE zona_id = ?',
    )
      .bind(CCS.id)
      .first<{ presupuesto: number; tope_diario: number }>();
    expect(r).toEqual({ presupuesto: 100_000, tope_diario: 30_000 });
  });
});
