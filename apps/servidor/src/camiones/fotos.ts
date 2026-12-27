import { FOTOS_POR_CAMION } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { MAX_FOTO_BYTES, tipoReal } from '../rutas/fotos';
import { ErrorDatos } from '../validar';

/**
 * C-CAMIONES-GALERIA (26 dic 2026, orden de Richard por Gerencia: «como una especie de galería de los
 * camiones… hasta 10 fotos») — Venezuela. Las fotos del aviso de un camión: las que su conductor quiere
 * mostrar. Las del registro (placa, papeles) son otra cosa y siguen privadas.
 *
 * Viven en `camiones_fichas.fotos`, una lista de claves del almacén en orden: la primera es la portada.
 * Agregar y quitar son UNA sentencia, sin leer antes: diez fotos que llegan a la vez entran todas.
 */
type Imagen = { bytes: Uint8Array; tipo: string; bucket: R2Bucket };

export async function leerImagen(c: {
  env: Env;
  req: { arrayBuffer: () => Promise<ArrayBuffer> };
}): Promise<Imagen> {
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0)
    throw new ErrorDatos('Falta la foto. Tómala y vuelve a intentar.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  return { bytes, tipo, bucket: c.env.BUCKET };
}

/** El nombre de una foto es lo que va después de la última barra de su clave. */
export const idDeFoto = (clave: string) => clave.slice(clave.lastIndexOf('/') + 1);

/** Las claves guardadas de un camión, en orden. */
export function clavesDe(fotos: string | null | undefined): string[] {
  return fotos ? (JSON.parse(fotos) as string[]) : [];
}

export async function fotosDe(db: D1Database, vehiculoId: string): Promise<string[]> {
  const f = await db
    .prepare('SELECT fotos FROM camiones_fichas WHERE vehiculo_id = ?')
    .bind(vehiculoId)
    .first<{ fotos: string }>();
  return clavesDe(f?.fotos);
}

const SUBIDA = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Guarda una foto al final de la galería. `subida` es la marca que le puso la app: si la respuesta se
 * perdió y la manda otra vez, es la misma foto y no se repite.
 */
export async function agregarFoto(
  db: D1Database,
  a: { vehiculoId: string; conductorId: string; subida?: string },
  foto: Imagen,
): Promise<{ id: string; nueva: boolean }> {
  if (a.subida && !SUBIDA.test(a.subida))
    throw new ErrorDatos('No pudimos recibir esa foto. Vuelve a elegirla.', 'foto', 400);
  const id = `${a.vehiculoId}-${a.subida ?? nuevoId()}`;
  const clave = `camiones/${a.conductorId}/${id}`;
  const antes = await fotosDe(db, a.vehiculoId);
  if (antes.includes(clave)) return { id, nueva: false };
  if (antes.length >= FOTOS_POR_CAMION) throw llena();
  await guardarFoto(foto.bucket, clave, foto.bytes, foto.tipo);
  const r = await db
    .prepare(
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, fotos) VALUES (?1, ?2, json_array(?3))
       ON CONFLICT(vehiculo_id) DO UPDATE SET fotos = json_insert(fotos, '$[#]', ?3), actualizado_en = datetime('now')
        WHERE json_array_length(fotos) < ${FOTOS_POR_CAMION}
          AND NOT EXISTS (SELECT 1 FROM json_each(camiones_fichas.fotos) WHERE value = ?3)`,
    )
    .bind(a.vehiculoId, a.conductorId, clave)
    .run();
  if (Number(r.meta.changes) > 0) return { id, nueva: true };
  // Dos envíos a la vez: o es la misma foto, que ya quedó, o se llenó mientras subía.
  if ((await fotosDe(db, a.vehiculoId)).includes(clave)) return { id, nueva: false };
  await borrarArchivo(foto.bucket, clave);
  throw llena();
}

const llena = () =>
  new ErrorDatos('Tu camión ya tiene 10 fotos. Borra una para agregar otra.', 'foto', 409);

const borrarArchivo = (bucket: R2Bucket, clave: string) =>
  bucket
    .delete(clave)
    .catch((e: unknown) => console.error('camiones: borrar una foto', clave, String(e)));

/** Pone la galería en ese orden (la primera es la portada). Tienen que ser las mismas fotos que hay. */
export async function ordenarFotos(db: D1Database, vehiculoId: string, ids: readonly string[]) {
  const antes = await fotosDe(db, vehiculoId);
  const claves = ids.flatMap((id) => antes.find((c) => idDeFoto(c) === id) ?? []);
  const mismas = new Set(claves).size === antes.length && ids.length === antes.length;
  const r = mismas
    ? await db
        .prepare(
          "UPDATE camiones_fichas SET fotos = ?, actualizado_en = datetime('now') WHERE vehiculo_id = ? AND fotos = ?",
        )
        .bind(JSON.stringify(claves), vehiculoId, JSON.stringify(antes))
        .run()
    : null;
  if (!Number(r?.meta.changes ?? 0))
    throw new ErrorDatos('Tus fotos cambiaron. Míralas de nuevo y ordénalas.', 'fotos', 409);
}

/** Quita una foto de la galería y del almacén. Repetirlo no hace nada. */
export async function quitarFoto(
  env: Env,
  db: D1Database,
  vehiculoId: string,
  id: string,
): Promise<boolean> {
  const clave = (await fotosDe(db, vehiculoId)).find((c) => idDeFoto(c) === id);
  if (!clave) return false;
  await db
    .prepare(
      `UPDATE camiones_fichas SET actualizado_en = datetime('now'),
              fotos = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(camiones_fichas.fotos)
                        WHERE value != ?2 ORDER BY key))
        WHERE vehiculo_id = ?1`,
    )
    .bind(vehiculoId, clave)
    .run();
  if (env.BUCKET) await borrarArchivo(env.BUCKET, clave);
  return true;
}

/** Sirve una foto de la galería. `publica` = la puede guardar la caché; si no, solo la ve quien la pidió. */
export async function servirFoto(
  env: Env,
  fotos: readonly string[],
  id: string,
  publica: boolean,
): Promise<Response> {
  const clave = fotos.find((c) => idDeFoto(c) === id);
  const archivo = clave && env.BUCKET ? await env.BUCKET.get(clave) : null;
  if (!archivo) throw new ErrorDatos('Esa foto ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': publica ? 'public, max-age=86400' : 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
