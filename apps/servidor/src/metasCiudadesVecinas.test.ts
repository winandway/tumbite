import { describe, expect, it } from 'vitest';
import { guardarPareja } from './ciudadesVecinas';
import { misMetas, pagarMetas, pagarMetasDelViaje } from './metasBono';
import { mundo } from './pruebas/ayuda';

/**
 * C-CIUDADES-VECINAS (27 dic 2026, decisión de Richard: «Solo los de su ciudad») — todos los países.
 * Entre dos ciudades que comparten conductores, cada quien cobra los bonos por meta de la ciudad donde
 * está REGISTRADO, todos sus viajes le cuentan para esa meta y ninguno se cobra dos veces. Sin pareja
 * guardada, nada cambia.
 */
const VAL = 'VE-CAR-VALENCIA';
const GUA = 'VE-CAR-EJEMPLO';
const LEJOS = 'VE-CAR-LEJOS';
const AHORA = "datetime('now', '-10 minutes')";

async function escenario(o: { pareja?: boolean | null } = {}) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const cond = await m.cuenta('repartidor', 'Marina Ejemplo');
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  for (const [id, nombre] of [
    [VAL, 'Valencia'],
    [GUA, 'Ciudad vecina'],
    [LEJOS, 'Ciudad lejana'],
  ])
    await q(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, 'VE', 'USD', 'America/Caracas', 10.2, -68, 8, 1) ON CONFLICT(id) DO UPDATE SET activa = 1`,
      id,
      nombre,
    );
  /** Donde está registrado y, aparte, donde lo pone su ubicación. */
  const registrar = async (cuenta: string, ubicacion = cuenta) => {
    await q('UPDATE usuarios SET zona_id = ? WHERE id = ?', cuenta, cond.id);
    await q('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?', ubicacion, cond.id);
  };
  await q('INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES (?, ?)', cond.id, GUA);
  await registrar(GUA);
  const meta = (id: string, zona: string, objetivo = 2) =>
    q(
      `INSERT INTO metas_bono (id, nombre, zona_id, servicios_json, objetivo, bono, moneda, presupuesto, inicio, fin, creado_por)
       VALUES (?, ?, ?, '["moto","carro"]', ?, 300, 'USD', 9000, datetime('now', '-1 day'), datetime('now', '+1 day'), ?)`,
      id,
      `Meta ${id}`,
      zona,
      objetivo,
      cliente.id,
    );
  let n = 0;
  const viaje = async (zona: string) => {
    const id = `op-${++n}`;
    await q(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, zona_id, cliente_id, conductor_id, estado_general, creado_en, actualizado_en)
       VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada', ${AHORA}, ${AHORA})`,
      id,
      zona,
      cliente.id,
      cond.id,
    );
    return id;
  };
  const pareja = (encendido: boolean) => guardarPareja(m.DB, { a: VAL, b: GUA, encendido });
  if (o.pareja !== null) await pareja(o.pareja ?? true);
  const premios = async () =>
    (
      await m.DB.prepare(
        'SELECT meta_id FROM metas_bono_premios WHERE conductor_id = ? ORDER BY meta_id',
      )
        .bind(cond.id)
        .all<{ meta_id: string }>()
    ).results.map((r) => r.meta_id);
  const ve = async () =>
    (await misMetas(m.DB, cond.id)).map((x) => [x.id, x.hechos, x.cobrado] as const);
  return { db: m.DB, q, cond, registrar, meta, viaje, pareja, premios, ve };
}

describe('C-CIUDADES-VECINAS: los bonos por meta, solo los de su ciudad', () => {
  it('no cobra el bono de la vecina, y esos viajes sí le cuentan para el de la suya', async () => {
    const e = await escenario();
    await e.meta('de-valencia', VAL, 1);
    await e.meta('de-la-suya', GUA, 2);
    const id = await e.viaje(VAL);
    expect(await pagarMetas(undefined, e.db)).toBe(0);
    expect(await pagarMetasDelViaje(undefined, e.db, id)).toBe(0);
    expect(await e.ve()).toEqual([['de-la-suya', 1, false]]);
    await e.viaje(GUA);
    expect(await pagarMetas(undefined, e.db)).toBe(1);
    expect(await pagarMetas(undefined, e.db)).toBe(0);
    expect(await e.premios()).toEqual(['de-la-suya']);
    expect(await e.ve()).toEqual([['de-la-suya', 2, true]]);
  });

  it('solo con viajes en la vecina también cumple la suya, por el reloj y por el cobro aprobado', async () => {
    for (const via of ['reloj', 'aprobado']) {
      const e = await escenario();
      await e.meta('de-la-suya', GUA, 1);
      const id = await e.viaje(VAL);
      const pagados =
        via === 'reloj'
          ? await pagarMetas(undefined, e.db)
          : await pagarMetasDelViaje(undefined, e.db, id);
      expect(pagados, via).toBe(1);
      expect(await e.premios()).toEqual(['de-la-suya']);
    }
  });

  it('manda la ciudad donde está registrado, no donde lo pone su ubicación', async () => {
    const e = await escenario();
    await e.meta('de-valencia', VAL, 1);
    await e.meta('de-la-suya', GUA, 1);
    await e.registrar(GUA, VAL);
    expect(
      await e.db
        .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(e.cond.id)
        .first<{ zona_id: string }>(),
    ).toEqual({ zona_id: VAL });
    await e.viaje(VAL);
    expect(await e.ve()).toEqual([['de-la-suya', 1, false]]);
    await pagarMetas(undefined, e.db);
    expect(await e.premios()).toEqual(['de-la-suya']);
  });

  it('un viaje ya cobrado no se cobra otra vez al cambiar de ciudad; los nuevos sí cuentan', async () => {
    const e = await escenario();
    await e.meta('de-valencia', VAL, 1);
    await e.meta('de-la-suya', GUA, 1);
    await e.viaje(VAL);
    expect(await pagarMetas(undefined, e.db)).toBe(1);
    await e.registrar(VAL);
    expect(await e.ve()).toEqual([['de-valencia', 0, false]]);
    expect(await pagarMetas(undefined, e.db)).toBe(0);
    expect(await e.premios()).toEqual(['de-la-suya']);
    // Un viaje hecho DESPUÉS de cobrar es nuevo: ese sí cuenta para su ciudad de ahora.
    await e.q("UPDATE metas_bono_premios SET creado_en = datetime('now', '-20 minutes')");
    await e.viaje(VAL);
    expect((await e.ve())[0]?.[1]).toBeGreaterThan(0);
  });

  it('lo ya ganado no se toca: el bono de la vecina cobrado antes de unirlas sigue, y no se repite', async () => {
    const e = await escenario({ pareja: null });
    await e.meta('de-valencia', VAL, 1);
    await e.meta('de-la-suya', GUA, 1);
    await e.viaje(VAL);
    // Sin pareja guardada, como hoy: cuenta la ciudad del viaje.
    expect(await pagarMetas(undefined, e.db)).toBe(1);
    expect(await e.premios()).toEqual(['de-valencia']);
    await e.pareja(true);
    expect(await pagarMetas(undefined, e.db)).toBe(0);
    expect(await e.premios()).toEqual(['de-valencia']);
  });

  it('al apagar la pareja, los viajes que ya hizo no pasan a cobrar el bono de la vecina', async () => {
    const e = await escenario();
    await e.meta('de-valencia', VAL, 1);
    await e.meta('de-la-suya', GUA, 2);
    await e.viaje(VAL);
    await e.pareja(false);
    expect(await pagarMetas(undefined, e.db)).toBe(0);
    expect(await e.ve()).toEqual([['de-la-suya', 1, false]]);
  });

  // Los dos siguientes los encontró el tesorero al revisar (27 dic).
  it('quien está registrado en otra ciudad no cobra la meta de una pareja por viajes hechos en la otra', async () => {
    const e = await escenario();
    await e.registrar(LEJOS);
    await e.meta('de-valencia', VAL, 2);
    await e.meta('de-guacara', GUA, 1);
    const id = await e.viaje(VAL);
    expect(await pagarMetas(undefined, e.db)).toBe(0);
    expect(await pagarMetasDelViaje(undefined, e.db, id)).toBe(0);
    // En la ciudad del viaje sigue como hoy: cuenta y cobra allí.
    await e.viaje(VAL);
    expect(await pagarMetas(undefined, e.db)).toBe(1);
    expect(await e.premios()).toEqual(['de-valencia']);
  });

  it('quien está registrado en otra ciudad y cumple en las dos cobra las dos, como hoy', async () => {
    const e = await escenario();
    await e.registrar(LEJOS);
    await e.meta('de-valencia', VAL, 2);
    await e.meta('de-guacara', GUA, 1);
    await e.viaje(VAL);
    await e.viaje(VAL);
    await e.viaje(GUA);
    await pagarMetas(undefined, e.db);
    await pagarMetas(undefined, e.db);
    expect(await e.premios()).toEqual(['de-guacara', 'de-valencia']);
  });

  it('si el bono necesitó el viaje de la vecina, ese viaje no vuelve a pagar; si no lo necesitó, sí cuenta', async () => {
    for (const [propios, vuelve] of [
      [1, false],
      [2, true],
    ] as const) {
      const e = await escenario();
      await e.meta('de-la-suya', GUA, 2);
      await e.meta('de-valencia', VAL, 1);
      for (let i = 0; i < propios; i++) await e.viaje(GUA);
      await e.viaje(VAL);
      expect(await pagarMetas(undefined, e.db)).toBe(1);
      await e.registrar(VAL);
      expect(await pagarMetas(undefined, e.db), `${propios} propios`).toBe(vuelve ? 1 : 0);
    }
  });

  it('con tres ciudades en cadena, un viaje se cobra una sola vez, aunque cambie de ciudad', async () => {
    const e = await escenario();
    await guardarPareja(e.db, { a: GUA, b: LEJOS, encendido: true });
    await e.registrar(LEJOS);
    await e.meta('de-valencia', VAL, 1);
    await e.meta('de-guacara', GUA, 1);
    await e.meta('de-lejos', LEJOS, 1);
    await e.viaje(GUA);
    expect(await pagarMetas(undefined, e.db)).toBe(1);
    expect(await e.premios()).toEqual(['de-lejos']);
    for (const otra of [GUA, VAL]) {
      await e.registrar(otra);
      expect(await pagarMetas(undefined, e.db), otra).toBe(0);
    }
    expect(await e.premios()).toEqual(['de-lejos']);
  });

  it('con la pareja guardada, el reloj no recorre las metas viejas por cada viaje', async () => {
    const e = await escenario();
    await e.meta('de-guacara', GUA, 9);
    await e.viaje(VAL);
    const vistas = new Set<string>();
    const db = {
      prepare: (sql: string) => {
        if (sql.includes('metas_bono ym')) vistas.add(sql);
        return e.db.prepare(sql);
      },
      batch: (x: D1PreparedStatement[]) => e.db.batch(x),
    } as unknown as D1Database;
    await pagarMetas(undefined, db);
    await misMetas(db, e.cond.id);
    expect(vistas.size).toBeGreaterThanOrEqual(2);
    for (const sql of vistas) {
      const n = new Set(sql.match(/\?\d+/g)).size || (sql.match(/\?/g) ?? []).length;
      const { results } = await e.db
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .bind(...Array.from({ length: n }, () => null))
        .all<{ detail: string }>();
      const deMetas = results.map((r) => r.detail).filter((d) => /\bym\b/.test(d));
      expect(deMetas.length).toBeGreaterThan(0);
      for (const d of deMetas) expect(d).toMatch(/^SEARCH ym USING INDEX metas_bono_vigentes/);
    }
  });

  it('una ciudad que no es su pareja sigue como hoy', async () => {
    const e = await escenario();
    await e.meta('de-lejos', LEJOS, 1);
    await e.meta('de-la-suya', GUA, 1);
    await e.viaje(LEJOS);
    expect(await e.ve()).toEqual([['de-la-suya', 0, false]]);
    expect(await pagarMetas(undefined, e.db)).toBe(1);
    expect(await e.premios()).toEqual(['de-lejos']);
  });
});
