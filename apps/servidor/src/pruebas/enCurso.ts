/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: deja a un conductor con un pedido en curso. Desde el 26 dic 2026 los
 * avisos completos de una emergencia salen solo si había algo en curso (o no se pudo saber).
 */
export async function ocupar(m: { DB: D1Database }, conductorId: string): Promise<void> {
  await m.DB.prepare(
    "INSERT OR IGNORE INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
  )
    .bind(conductorId)
    .run();
}
export const desocupar = (m: { DB: D1Database }, conductorId: string) =>
  m.DB.prepare('DELETE FROM conductor_ocupacion WHERE conductor_id = ?').bind(conductorId).run();
