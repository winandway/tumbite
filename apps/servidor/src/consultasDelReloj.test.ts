import { describe, expect, it } from 'vitest';
import { ACCION_REPONER, REPETIR_SIN_PEDIDO_SQL } from './destrabePedidos';
import { LO_PEDIDO_YA_LLEGO, SUBIDAS_VIEJAS_SQL } from './documentosEsperando';
import { EN_PAUSA_SQL } from './pausa';
import { mundo } from './pruebas/ayuda';
import { REGALOS_ATRASADOS_SQL } from './regaloComercio';
import { SESIONES_VENCIDAS_SQL } from './rutas/operacion';

/**
 * C-REPETIR-CON-PEDIDO y C-PEDIDO-SE-SUBE (27 dic 2026, condición de Gerencia) — todos los países. Las dos
 * consultas del reloj que leían de más dan EXACTAMENTE lo mismo que antes, sobre los mismos casos, y con
 * fotos por repetir de verdad no recorren la base una vez por foto. La base de `lecturasPorPeticion` no
 * tiene ninguna, y por eso no lo veía.
 */

/** La de antes, tal cual: solo sirve para comparar. No se corre en producción. */
const ANTES = `SELECT p.conductor_id, p.clave, p.motivo, p.foto, p.creado_en AS pedido_en FROM (
         SELECT f.id AS foto, f.conductor_id, f.motivo, f.clave_pedido AS clave,
                COALESCE((SELECT MAX(q.creado_en) FROM pedidos_reemplazo q
                           WHERE q.conductor_id = f.conductor_id AND q.clave = f.clave_pedido),
                         (SELECT MAX(a.creado_en) FROM auditoria_admin a
                           WHERE a.objeto = 'conductor:' || f.conductor_id AND a.accion = 'verificacion.pedir_foto'
                             AND json_extract(a.despues_json, '$.paso') = f.paso),
                         f.creado_en) AS creado_en
           FROM (SELECT id, conductor_id, motivo, paso, creado_en,
                        CASE paso WHEN 'doc_frente' THEN 'cedula' WHEN 'licencia_frente' THEN 'licencia'
                          ELSE paso END AS clave_pedido
                   FROM verificacion_fotos
                  WHERE estado = 'repetir' AND paso IN ('doc_frente', 'cara', 'licencia_frente', 'seguro')) f
          WHERE NOT EXISTS (SELECT 1 FROM pedidos_reemplazo o WHERE o.conductor_id = f.conductor_id
                             AND o.clave = f.clave_pedido AND o.resuelto_en IS NULL)
            AND NOT EXISTS (SELECT 1 FROM auditoria_admin a WHERE a.objeto = 'conductor:' || f.conductor_id
                             AND a.accion = '${ACCION_REPONER}' AND json_extract(a.despues_json, '$.foto') = f.id)) p
         JOIN usuarios u ON u.id = p.conductor_id AND u.activo = 1
        WHERE NOT ${LO_PEDIDO_YA_LLEGO}
          AND (p.clave IN ('cedula', 'cara') OR EXISTS (SELECT 1 FROM vehiculos v
                WHERE v.conductor_id = p.conductor_id AND v.tipo IN ('moto', 'carro')
                  AND v.estado NOT IN ('retirado', 'suspendido')))
        GROUP BY p.conductor_id, p.clave`;

/** Números que se repiten en cada corrida: la misma mezcla de casos siempre. */
const dado = () => {
  let x = 7;
  return (n: number) => (x = (x * 48_271) % 2_147_483_647) % n;
};

async function sembrado(personas: number) {
  const m = mundo();
  await m.llamar('GET', '/datos/version');
  const d = dado();
  const una = <T>(xs: readonly T[]) => xs[d(xs.length)] as T;
  const hace = () => `-${1 + d(900)} hours`;
  const q = (sql: string, ...x: unknown[]) => m.DB.prepare(sql).bind(...x);
  const todo: D1PreparedStatement[] = [];
  for (let i = 0; i < personas; i++) {
    const u = `u${i}`;
    todo.push(
      q(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba) VALUES (?, ?, ?, 'repartidor', 'h', ?, ?)",
        ...[u, `${u}@prueba.test`, u, d(15) ? 1 : 0, d(20) ? 0 : 1],
      ),
      q('INSERT INTO repartidores (usuario_id) VALUES (?)', u),
      q(
        "INSERT INTO kyc (usuario_id, estado, enviado_en, revisado_en) VALUES (?, ?, datetime('now', ?), datetime('now', ?))",
        ...[u, una(['aprobado', 'aprobado', 'pendiente', 'rechazado']), hace(), hace()],
      ),
      q(
        'INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES (?, ?, ?, ?, ?)',
        ...[`v${i}`, u, una(['moto', 'carro', 'bicicleta']), `P${i}`],
        una(['aprobado', 'aprobado', 'en_revision', 'retirado', 'suspendido']),
      ),
      q(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en, revisado_en) VALUES (?, ?, 'seguro', 'k', ?, datetime('now', ?), datetime('now', ?))",
        ...[`d${i}`, `v${i}`, una(['aprobado', 'pendiente', 'rechazado']), hace(), hace()],
      ),
      q(
        "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, creado_en, revisado_en) VALUES (?, ?, ?, 'k', ?, datetime('now', ?), datetime('now', ?))",
        ...[`c${i}`, u, una(['licencia_moto', 'licencia_conducir'])],
        ...[una(['aprobado', 'pendiente', 'rechazado']), hace(), hace()],
      ),
    );
    for (const paso of ['doc_frente', 'doc_reverso', 'cara', 'licencia_frente', 'seguro']) {
      const clave =
        paso === 'doc_frente' ? 'cedula' : paso === 'licencia_frente' ? 'licencia' : paso;
      todo.push(
        q(
          "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, motivo, creado_en) VALUES (?, ?, ?, ?, 'VE', ?, 'm', datetime('now', ?))",
          ...[`f${i}${paso}`, u, paso, `k${i}${paso}`, d(3) ? 'vigente' : 'repetir', hace()],
        ),
      );
      if (clave !== 'doc_reverso' && !d(2))
        todo.push(
          q(
            `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_por, creado_en, resuelto_en)
             VALUES (?, ?, ?, 'm', datetime('now'), ?, datetime('now', ?), ${d(3) ? "datetime('now')" : 'NULL'})`,
            ...[`p${i}${paso}`, u, clave, u, hace()],
          ),
        );
      if (!d(3))
        todo.push(
          q(
            "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en) VALUES (?, ?, ?, '{}', ?, datetime('now', ?))",
            ...[u, una(['verificacion.pedir_foto', ACCION_REPONER, 'otra.cosa']), `conductor:${u}`],
            ...[JSON.stringify({ paso, foto: `f${i}${paso}` }), hace()],
          ),
        );
    }
  }
  // Los casos torcidos: textos vacíos, nulos y repetidos, sobre las mismas personas.
  for (let i = 0; i < personas; i++) {
    const u = `u${i}`;
    if (!d(4))
      // Una fila de otra acción sin nada escrito: leer su JSON tumba la consulta entera.
      todo.push(
        q(
          "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en) VALUES (?, 'otra.cosa', ?, '', ?, datetime('now', ?))",
          ...[u, `conductor:${u}`, una(['', 'no es json', '{}', '{"paso":null}']), hace()],
        ),
      );
    if (!d(4))
      for (const cerrado of ["datetime('now')", 'NULL'])
        todo.push(
          q(
            `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_por, creado_en, resuelto_en)
             VALUES (?, ?, 'cara', '', datetime('now'), ?, datetime('now', ?), ${cerrado}) ON CONFLICT DO NOTHING`,
            ...[`x${i}${cerrado}`, u, u, hace()],
          ),
        );
    if (!d(4))
      for (const n of [1, 2])
        todo.push(
          q(
            "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en) VALUES (?, 'verificacion.pedir_foto', ?, '{}', '{\"paso\":\"seguro\"}', datetime('now', ?))",
            ...[u, `conductor:${u}`, `-${n * (1 + d(300))} hours`],
          ),
        );
    if (!d(6)) todo.push(q("UPDATE verificacion_fotos SET motivo = '' WHERE conductor_id = ?", u));
    if (!d(4))
      // Otra foto «por repetir» del mismo paso, con otro motivo: solo una puede salir, y siempre la misma.
      todo.push(
        q(
          "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, motivo, creado_en) VALUES (?, ?, 'cara', 'k2', 'VE', 'repetir', 'otra', datetime('now', ?))",
          ...[`a${i}cara`, u, hace()],
        ),
      );
  }
  for (let i = 0; i < todo.length; i += 200) await m.DB.batch(todo.slice(i, i + 200));
  const filas = async (sql: string, ...x: unknown[]) =>
    (
      await m.DB.prepare(sql)
        .bind(...x)
        .all()
    ).results
      .map((r) => JSON.stringify(r))
      .sort();
  return { m, filas };
}

describe('las consultas del reloj leen menos y contestan lo mismo', () => {
  it('reponer pedidos: las mismas personas, con la misma fecha, que la consulta de antes', async () => {
    const s = await sembrado(300);
    const antes = await s.filas(ANTES);
    expect(antes.length).toBeGreaterThan(20);
    expect(await s.filas(REPETIR_SIN_PEDIDO_SQL)).toEqual(antes);
    // Las mismas veinticinco primeras en cada vuelta, y en el mismo orden.
    const enOrden = async (sql: string) => (await s.m.DB.prepare(`${sql} LIMIT 25`).all()).results;
    expect(await enOrden(REPETIR_SIN_PEDIDO_SQL)).toEqual(await enOrden(ANTES));
  });

  it('lo que espera al equipo: las mismas filas con el orden fijo que sin él', async () => {
    const s = await sembrado(300);
    const sinOrden = SUBIDAS_VIEJAS_SQL.replace('CROSS JOIN usuarios u', 'JOIN usuarios u');
    expect(sinOrden).not.toBe(SUBIDAS_VIEJAS_SQL);
    const antes = await s.filas(sinOrden);
    expect(antes.length).toBeGreaterThan(50);
    expect(await s.filas(SUBIDAS_VIEJAS_SQL)).toEqual(antes);
  });

  it('con muchas fotos por repetir, los pedidos y la auditoría se leen una vez, no una por foto', async () => {
    const s = await sembrado(300);
    const plan = async (sql: string) =>
      (await s.m.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).all<{ detail: string }>()).results.filter(
        (x) => /^(SCAN|SEARCH) (a|q|pedidos_reemplazo)\b/.test(x.detail),
      ).length;
    // Antes, 17 pasadas: una por cada uso de la fecha, y por cada foto. Se mira el plan y no el medidor,
    // que no multiplica las subconsultas repetidas (con el motor de D1: 117.050 filas antes, 15.096 ahora).
    expect(await plan(ANTES)).toBeGreaterThan(10);
    expect(await plan(REPETIR_SIN_PEDIDO_SQL)).toBe(2);
  });
});

/**
 * C-RELOJ-CON-HOLGURA (27 dic 2026, Gerencia) — todos los países. Los índices y el orden nuevos solo cambian
 * CÓMO se busca: cada consulta contesta lo mismo que sin ellos, y ninguna recorre ya la tabla entera.
 */
describe('C-RELOJ-CON-HOLGURA · los índices nuevos no cambian ninguna respuesta', () => {
  const plan = async (db: D1Database, sql: string, ...x: unknown[]) =>
    (
      await db
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .bind(...x)
        .all<{ detail: string }>()
    ).results.map((r) => r.detail);

  it('fotos por repetir: con el índice, las mismas personas, motivos y fotos', async () => {
    const s = await sembrado(300);
    const correr = async (sql: string) => (await s.m.DB.prepare(sql).all()).results;
    expect((await plan(s.m.DB, REPETIR_SIN_PEDIDO_SQL)).join(' | ')).toContain(
      'SCAN verificacion_fotos USING INDEX verificacion_fotos_por_repetir',
    );
    const con = await correr(REPETIR_SIN_PEDIDO_SQL);
    // La de antes, además, sin el índice: tal como corría.
    await s.m.DB.prepare('DROP INDEX verificacion_fotos_por_repetir').run();
    const sin = await correr(ANTES);
    expect(sin.length).toBeGreaterThan(25);
    expect(con).toEqual(sin);
    // Con dos fotos del mismo paso sale una sola, y es la misma de antes (la siembra las tiene).
    const dobles = await correr(
      "SELECT conductor_id FROM verificacion_fotos WHERE estado = 'repetir' GROUP BY conductor_id, paso HAVING COUNT(*) > 1",
    );
    expect(dobles.length).toBeGreaterThan(20);
  });

  it('sesiones vencidas: se borran las mismas quinientas, y en la vuelta siguiente el resto', async () => {
    const VIEJA =
      "DELETE FROM sesiones WHERE rowid IN (SELECT rowid FROM sesiones WHERE expira_en < datetime('now', ?) LIMIT 500)";
    const quedan = async (sql: string, sinIndice: boolean) => {
      const m = mundo();
      await m.llamar('GET', '/datos/version');
      if (sinIndice) await m.DB.prepare('DROP INDEX sesiones_vencen').run();
      await m.DB.prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES ('u', 'u@prueba.test', 'u', 'cliente', 'h')",
      ).run();
      const d = dado();
      // Fechas fijas: vencidas de hace mucho, repetidas, vigentes, y textos que no son fecha.
      const fechas = ['2020-01-01 00:00:00', '2020-01-01 00:00:00', '2099-01-01 00:00:00', '', 'x'];
      await m.DB.batch(
        Array.from({ length: 1500 }, (_, i) =>
          m.DB.prepare('INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, ?)').bind(
            `s${i}`,
            'u',
            d(2) ? `20${10 + d(10)}-0${1 + d(9)}-01 00:00:00` : (fechas[d(5)] as string),
          ),
        ),
      );
      const pasos: string[][] = [];
      for (let i = 0; i < 4; i++) {
        await m.DB.prepare(sql).bind('-8 days').run();
        pasos.push(
          (
            await m.DB.prepare('SELECT id FROM sesiones ORDER BY id').all<{ id: string }>()
          ).results.map((r) => r.id),
        );
      }
      return { pasos, plan: await plan(m.DB, sql, '-8 days') };
    };
    const [antes, ahora] = [await quedan(VIEJA, true), await quedan(SESIONES_VENCIDAS_SQL, false)];
    expect(antes.pasos[0]?.length).toBe(1000);
    expect(antes.pasos[1]?.length).toBe(500);
    expect(ahora.pasos).toEqual(antes.pasos);
    expect(ahora.plan.join(' | ')).toContain('sesiones_vencen (expira_en<?)');
  });

  it('comercios: el regalo atrasado y los que están en pausa salen igual y en el mismo orden', async () => {
    const VIEJA = `SELECT r.id FROM restaurantes r JOIN regalo_comercio_nuevo g ON g.zona_id = r.zona_id AND g.activo = 1
        WHERE r.estado = 'aprobado' AND r.creado_en >= COALESCE(g.encendido_en, g.actualizado_en)
          AND NOT EXISTS (SELECT 1 FROM regalos_comercio_dados d WHERE d.restaurante_id = r.id)
          AND NOT EXISTS (SELECT 1 FROM regalos_comercio_negados n WHERE n.restaurante_id = r.id)
        ORDER BY r.creado_en LIMIT 25`;
    const m = mundo();
    await m.llamar('GET', '/datos/version');
    const d = dado();
    const una = <T>(xs: readonly T[]) => xs[d(xs.length)] as T;
    const q = (sql: string, ...x: unknown[]) => m.DB.prepare(sql).bind(...x);
    const zonas = ['Z-1', 'Z-2', 'Z-3', 'Z-4'];
    await m.DB.batch([
      ...Array.from({ length: 300 }, (_, i) =>
        q(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'd', 'restaurante', 'h')",
          ...[`d${i}`, `d${i}@prueba.test`],
        ),
      ),
      ...zonas.map((z, i) =>
        q(
          'INSERT OR REPLACE INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, actualizado_en, encendido_en) VALUES (?, 100, 1000, ?, ?, ?)',
          ...[z, i === 3 ? 0 : 1, '2026-01-02 00:00:00', i === 1 ? null : '2026-01-03 00:00:00'],
        ),
      ),
      ...Array.from({ length: 300 }, (_, i) =>
        q(
          'INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id, creado_en, pausa_aviso_en) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ...[`r${i}`, `d${i}`, `r${i}`, una(['aprobado', 'aprobado', 'pendiente'])],
          // Pocas fechas distintas a propósito: los empates tienen que salir en el mismo orden.
          ...[
            una([...zonas, 'Z-5']),
            `2026-01-0${1 + d(6)} 00:00:00`,
            d(3) ? null : '2026-01-05 00:00:00',
          ],
        ),
      ),
    ]);
    const filas = async (sql: string, ...x: unknown[]) => (await q(sql, ...x).all()).results;
    for (const limite of ['LIMIT 25', 'LIMIT 1000']) {
      const antes = await filas(VIEJA.replace('LIMIT 25', limite));
      expect(antes.length).toBeGreaterThan(24);
      expect(await filas(REGALOS_ATRASADOS_SQL.replace('LIMIT 25', limite))).toEqual(antes);
    }
    expect((await plan(m.DB, REGALOS_ATRASADOS_SQL))[0]).toMatch(/^SCAN g/);
    const porId = (xs: Record<string, unknown>[]) => xs.map((x) => JSON.stringify(x)).sort();
    const con = await filas(EN_PAUSA_SQL, '-5 minutes');
    expect((await plan(m.DB, EN_PAUSA_SQL, '-5 minutes')).join(' | ')).toContain(
      'restaurantes_en_pausa',
    );
    await m.DB.prepare('DROP INDEX restaurantes_en_pausa').run();
    const sin = await filas(EN_PAUSA_SQL, '-5 minutes');
    expect(sin.length).toBeGreaterThan(50);
    expect(porId(con)).toEqual(porId(sin));
  });
});
