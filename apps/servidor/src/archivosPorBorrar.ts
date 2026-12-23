import { guardarError } from './errores';

/**
 * C-BORRADO-RECARGAS (23 dic 2026, Gerencia con Astra): al borrar una cuenta, una carpeta del almacén
 * que no se pudo borrar NUNCA se pierde en silencio. Queda anotada en `archivos_por_borrar` (con el
 * error, sin datos de la persona), el error queda en el registro de errores y la tarea «fotos» del
 * reloj la reintenta cada hora hasta borrarla. La cuenta igual se borra: la persona no se queda con
 * un error a medias por un fallo del almacén.
 */

/**
 * Borra la carpeta entera, página por página (el almacén entrega hasta 1000 por página). Después de
 * borrar una página vuelve a pedir la primera: lo borrado ya no sale y no depende del cursor.
 */
async function borrarPaginas(bucket: R2Bucket, prefijo: string) {
  for (let vuelta = 0; vuelta < 1000; vuelta++) {
    const lista = await bucket.list({ prefix: prefijo });
    if (!lista.objects.length) return;
    await bucket.delete(lista.objects.map((o) => o.key));
    if (!lista.truncated) return;
  }
  throw new Error('borrado: la carpeta no se vació tras 1000 páginas');
}

/** Borra la carpeta; si falla, la deja anotada para reintentar. Devuelve si quedó borrada. */
export async function borrarCarpeta(
  bucket: R2Bucket,
  db: D1Database,
  prefijo: string,
): Promise<boolean> {
  if (!prefijo.endsWith('/')) throw new Error(`borrarCarpeta: «${prefijo}» no es una carpeta`);
  try {
    await borrarPaginas(bucket, prefijo);
    return true;
  } catch (e) {
    console.error('borrado: una carpeta no se pudo borrar; queda para reintentar', String(e));
    await db
      .prepare(
        `INSERT INTO archivos_por_borrar (carpeta, intentos, ultimo_error) VALUES (?, 1, ?)
         ON CONFLICT(carpeta) DO UPDATE SET intentos = intentos + 1, ultimo_error = excluded.ultimo_error,
         actualizado_en = datetime('now')`,
      )
      .bind(prefijo, String(e).slice(0, 300))
      .run();
    await guardarError(db, 'BORRADO', 'borrar-cuenta/archivos', e).catch((x: unknown) =>
      console.error('borrado: no se pudo registrar el error', String(x)),
    );
    return false;
  }
}

/** El reintento (tarea «fotos», cada hora): las más viejas primero, como mucho `max` por vuelta. */
export async function reintentarArchivosPorBorrar(db: D1Database, bucket: R2Bucket, max = 50) {
  const { results } = await db
    .prepare('SELECT carpeta FROM archivos_por_borrar ORDER BY actualizado_en LIMIT ?')
    .bind(max)
    .all<{ carpeta: string }>();
  let borradas = 0;
  for (const { carpeta } of results) {
    try {
      await borrarPaginas(bucket, carpeta);
      await db.prepare('DELETE FROM archivos_por_borrar WHERE carpeta = ?').bind(carpeta).run();
      borradas++;
    } catch (e) {
      console.error('borrado: el reintento de una carpeta volvió a fallar', String(e));
      await db
        .prepare(
          `UPDATE archivos_por_borrar SET intentos = intentos + 1, ultimo_error = ?,
           actualizado_en = datetime('now') WHERE carpeta = ?`,
        )
        .bind(String(e).slice(0, 300), carpeta)
        .run();
    }
  }
  return { revisadas: results.length, borradas };
}
