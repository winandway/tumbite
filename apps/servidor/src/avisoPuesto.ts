/**
 * C-AVISO-PUESTO (26 dic 2026) — todos los países. Driver (Android) puso en el teléfono el aviso de esta
 * oferta: queda en SU fila la hora del servidor y el código corto (`CODIGOS_AVISO_PUESTO`). Una sola
 * escritura por oferta; nunca crea filas ni toca el estado. Es solo una medida: ninguna regla la lee.
 */
export async function anotarAvisoPuesto(
  db: D1Database,
  p: { operacionId: string; conductorId: string; codigo: string },
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE ofertas_operacion SET puesta_en = datetime('now'), puesta_codigo = ?
        WHERE operacion_id = ? AND conductor_id = ? AND puesta_en IS NULL`,
    )
    .bind(p.codigo, p.operacionId, p.conductorId)
    .run();
  return Number(r.meta.changes) > 0;
}
