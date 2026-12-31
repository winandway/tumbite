import { refCobroDeuda } from '../cancelacionCredito';
import { CUENTA_TUMBITE, escribirEnLibro } from '../internacional/libro';

/**
 * Deja una deuda como la dejaba el cierre de un viaje en efectivo hasta el 31 dic 2026: sumada al total,
 * marcada cobrada y descontada al conductor. Desde C-DEUDA-NUNCA-AL-CONDUCTOR eso ya no pasa, pero en
 * producción quedan viajes así: rechazarlos, anularlos y verlos en la billetera tiene que seguir bien.
 */
export async function cobrarDeudaComoAntes(
  db: D1Database,
  p: { deudaId: string; operacionId: string; conductorId: string },
) {
  const d = await db
    .prepare('SELECT monto, moneda FROM deudas_pasajero WHERE id = ?')
    .bind(p.deudaId)
    .first<{ monto: number; moneda: string }>();
  if (!d) throw new Error('no existe la deuda de prueba');
  const ref = await refCobroDeuda(db, p.deudaId, p.operacionId);
  await db.batch([
    db
      .prepare(
        "UPDATE deudas_pasajero SET estado = 'cobrada', resuelta_en = datetime('now'), cobrada_en = ? WHERE id = ?",
      )
      .bind(p.operacionId, p.deudaId),
    db
      .prepare(
        'UPDATE viajes SET total_final_centavos = total_final_centavos + ? WHERE operacion_id = ?',
      )
      .bind(d.monto, p.operacionId),
    db
      .prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, ?, 'ajuste', ?)",
      )
      .bind(crypto.randomUUID(), p.conductorId, -d.monto, ref),
    escribirEnLibro(
      db,
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         VALUES (?, ?, 'comisiones', 'US', ?, ?, 'cancelacion_recuperada', ?)`,
    ).bind(crypto.randomUUID(), CUENTA_TUMBITE, d.moneda, d.monto, `${ref}:recuperada`),
  ]);
}
