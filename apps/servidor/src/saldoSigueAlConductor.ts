import { zonaRealSql } from './cuentaPais';
import { sentenciaLibro, escribirEnLibro } from './internacional/libro';

/**
 * C-SALDO-SIGUE-AL-CONDUCTOR (11 dic 2026, emergencia de Richard: «que le agregue esos $5 a las
 * personas que se están registrando en cualquier parte de Venezuela») — todos los países.
 *
 * El saldo prepago vive en el libro por PAÍS (`libro.pais`). Jhon Gonzáles (Valencia) y Alix Mendez
 * (El Vigía) se registraron cuando su cuenta todavía estaba en Miami: el equipo les dio el regalo de
 * arranque ahí (bolsillo de Estados Unidos) y después su ciudad pasó a Venezuela. La ficha leía el
 * bolsillo de Venezuela: «Bono de bienvenida: 5 USD entregado» y «Saldo: $0.00», y el conductor no
 * podía usar sus 5 $ para trabajar.
 *
 * Ahora el saldo sigue al conductor: lo que tenga a favor en otro país, en la MISMA moneda del país de
 * su ciudad de hoy, pasa a ese país con dos asientos del libro (sale de allá y entra acá, mismo monto,
 * ninguna moneda se convierte). Idempotente: la referencia lleva el estado del bolsillo de origen, así
 * que repetirlo no mueve dos veces. Una deuda (saldo negativo) no se mueve: la cobra el país donde nació.
 * Corre en la vuelta de cada hora y al cambiar la ciudad del conductor. Sus cargas pasan también a
 * su ciudad de hoy (presupuesto de la ciudad y vencimiento con su país).
 */
const ZONA_REAL = zonaRealSql('r', 'u');

/**
 * La vuelta del reloj entra por las CARGAS (tabla chica) que quedaron en otro país: nunca recorre todo
 * el libro cada hora (C-LECTURAS-VUELTA-RUTAS). Al cambiar de ciudad se mira el libro de ESE conductor.
 */
const CANDIDATOS_RELOJ = `SELECT DISTINCT c.conductor_id FROM cargas_saldo_conductor c
    JOIN usuarios u ON u.id = c.conductor_id
    LEFT JOIN repartidores r ON r.usuario_id = u.id
    JOIN zonas z ON z.id = ${ZONA_REAL}
   WHERE c.pais <> z.pais AND c.moneda = z.moneda LIMIT 50`;

// Entra por la lista de cuentas (json_each + CROSS JOIN fija el orden en SQLite): nunca por todos
// los conductores.
const SQL_FUERA_DE_PAIS = `
  SELECT l.cuenta_id AS id, l.pais AS desde, z.pais AS hacia, z.id AS zona, l.moneda AS moneda,
         SUM(l.monto) AS saldo, COUNT(*) AS filas
    FROM json_each(?) j
    CROSS JOIN libro l ON l.cuenta_id = j.value AND l.bolsillo = 'prepago'
    CROSS JOIN usuarios u ON u.id = l.cuenta_id AND u.rol = 'repartidor'
    LEFT JOIN repartidores r ON r.usuario_id = u.id
    JOIN zonas z ON z.id = ${ZONA_REAL}
   GROUP BY l.cuenta_id, l.pais, l.moneda, z.pais, z.moneda
  HAVING l.pais <> z.pais AND l.moneda = z.moneda
   LIMIT 50`;

export async function traerSaldoAlPaisActual(
  db: D1Database,
  conductorId?: string,
): Promise<{ id: string; desde: string; hacia: string; monto: number }[]> {
  const ids = conductorId
    ? [conductorId]
    : (await db.prepare(CANDIDATOS_RELOJ).all<{ conductor_id: string }>()).results.map(
        (x) => x.conductor_id,
      );
  if (!ids.length) return [];
  const { results } = await db.prepare(SQL_FUERA_DE_PAIS).bind(JSON.stringify(ids)).all<{
    id: string;
    desde: string;
    hacia: string;
    zona: string;
    moneda: string;
    saldo: number;
    filas: number;
  }>();
  const movidos: { id: string; desde: string; hacia: string; monto: number }[] = [];
  for (const f of results) {
    // Sus cargas (regalo de arranque, cargas del equipo) pasan a su ciudad de hoy: cuentan en el
    // presupuesto de esa ciudad y vencen con su país. Nunca toca vence_en.
    await db
      .prepare(
        'UPDATE cargas_saldo_conductor SET zona_id = ?, pais = ? WHERE conductor_id = ? AND pais = ? AND moneda = ?',
      )
      .bind(f.zona, f.hacia, f.id, f.desde, f.moneda)
      .run();
    const monto = Number(f.saldo);
    // Una deuda (o un bolsillo en cero) no se mueve: la cobra el país donde nació.
    if (!Number.isSafeInteger(monto) || monto <= 0) continue;
    const ref = `traslado-pais:${f.id}:${f.desde}:${f.moneda}:${f.filas}:${monto}`;
    await db.batch([
      sentenciaLibro(db, {
        cuentaId: f.id,
        bolsillo: 'prepago',
        pais: f.desde,
        moneda: f.moneda,
        monto: -monto,
        concepto: 'traslado_pais_sale',
        referencia: `${ref}:sale`,
      }),
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'prepago', ?, ?, ?, 'traslado_pais_entra', ?
            WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?)`,
      ).bind(crypto.randomUUID(), f.id, f.hacia, f.moneda, monto, `${ref}:entra`, `${ref}:sale`),
    ]);
    movidos.push({ id: f.id, desde: f.desde, hacia: f.hacia, monto });
  }
  return movidos;
}
