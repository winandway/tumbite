import {
  DIAS_DOCUMENTOS,
  DOCUMENTOS_POR_FLETE,
  type DocumentoDeFlete,
  LARGO_NOMBRE_DOCUMENTO,
  MAX_DOCUMENTO_BYTES,
} from '@tumbite/compartido';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { tipoReal } from '../rutas/fotos';
import { ErrorDatos } from '../validar';
import { type FilaAcuerdo, SQL_FLETE_EN_REVISION } from './comun';

/**
 * C-CAMIONES-DOCUMENTOS (26 dic 2026, orden de Richard por Gerencia: «darle la opción de que suba 5
 * documentos en PDF para que el camionero lo vea») — Venezuela. Después de contratar, el cliente puede
 * adjuntar hasta cinco, en PDF o foto. Los ven solo él y el conductor contratado, y se borran solos.
 *
 * El tipo sale de los bytes, nunca del nombre ni de lo que diga el teléfono. Para abrir un PDF en el
 * visor del teléfono hace falta una dirección sin sesión: dura cinco minutos y está firmada con un
 * secreto de ese documento.
 */
const MINUTOS_ENLACE = 5;
export const MARCA_DE_SUBIDA = /^[A-Za-z0-9-]{8,64}$/;
/** Mientras el flete no se haya entregado. */
const SQL_ADMITE = `a.estado = 'aceptado' AND a.paso IN ('contratado', 'recogida', 'en_viaje')`;

type Fila = DocumentoDeFlete & {
  acuerdo_id: string;
  clave: string;
  secreto: string;
  cliente_id: string;
  conductor_id: string;
  estado: string;
};

const noEsta = () => new ErrorDatos('Ese documento ya no está disponible.', undefined, 404);

export async function documentosDe(db: D1Database, acuerdoId: string): Promise<DocumentoDeFlete[]> {
  const { results } = await db
    .prepare(
      'SELECT id, nombre, tipo FROM camiones_documentos WHERE acuerdo_id = ? ORDER BY creado_en, rowid',
    )
    .bind(acuerdoId)
    .all<DocumentoDeFlete>();
  return results;
}

/** El nombre que escribió el teléfono, sin ruta, sin extensión y sin nada raro. */
export function nombreLimpio(nombre: string | undefined, pdf: boolean): string {
  const limpio = (nombre ?? '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.(pdf|jpe?g|png|webp|heic)$/i, '')
    .replace(/[^\p{L}\p{N} .,()_-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LARGO_NOMBRE_DOCUMENTO)
    .trim();
  return limpio || (pdf ? 'PDF' : 'Foto');
}

const PDF = 'application/pdf';
const esPdf = (b: Uint8Array) => String.fromCharCode(...b.subarray(0, 5)) === '%PDF-';

type ConArchivo = { env: Env; req: { arrayBuffer: () => Promise<ArrayBuffer> } };
type Archivo = { bytes: Uint8Array; tipo: string; bucket: R2Bucket };

/** El PDF o la foto que llegó, con su tipo sacado de los bytes. */
export async function leerArchivo(c: ConArchivo): Promise<Archivo> {
  const bucket = c.env.BUCKET;
  if (!bucket)
    throw new ErrorDatos(
      'No pudimos guardar tu documento en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (!bytes.byteLength)
    throw new ErrorDatos('Ese archivo está vacío. Elige otro.', 'documento', 400);
  if (bytes.byteLength > MAX_DOCUMENTO_BYTES)
    throw new ErrorDatos('Ese archivo pesa demasiado. El máximo es 10 MB.', 'documento', 413);
  const tipo = esPdf(bytes) ? PDF : tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube un PDF o una foto.', 'documento', 415);
  return { bytes, tipo, bucket };
}

/** Un PDF va tal cual; una foto, sin los datos de dónde se tomó. */
export async function guardarArchivo(a: Archivo, clave: string) {
  if (a.tipo === PDF) await a.bucket.put(clave, a.bytes, { httpMetadata: { contentType: a.tipo } });
  else await guardarFoto(a.bucket, clave, a.bytes, a.tipo);
}

/** Guarda un documento. `nuevo: false` = ya estaba (la app lo mandó otra vez con la misma marca). */
export async function agregarDocumento(
  c: ConArchivo,
  db: D1Database,
  a: FilaAcuerdo,
  d: { nombre?: string; subida?: string },
): Promise<boolean> {
  if (d.subida && !MARCA_DE_SUBIDA.test(d.subida))
    throw new ErrorDatos('No pudimos recibir ese documento. Vuelve a elegirlo.', 'documento', 400);
  const archivo = await leerArchivo(c);
  const { tipo } = archivo;
  const id = nuevoId();
  const subida = d.subida ?? id;
  const clave = `camiones/${a.cliente_id}/documentos/${id}`;
  await guardarArchivo(archivo, clave);
  // Una sola sentencia: ni el sexto entra si llegan juntos, ni uno para un flete que ya terminó.
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_documentos (id, acuerdo_id, subida, nombre, tipo, clave, secreto)
       SELECT ?1, a.id, ?3, ?4, ?5, ?6, ?7 FROM camiones_acuerdos a
        WHERE a.id = ?2 AND ${SQL_ADMITE}
          AND (SELECT COUNT(*) FROM camiones_documentos WHERE acuerdo_id = ?2) < ${DOCUMENTOS_POR_FLETE}`,
    )
    .bind(id, a.id, subida, nombreLimpio(d.nombre, tipo === PDF), tipo, clave, nuevoToken())
    .run();
  if (Number(r.meta.changes) > 0) return true;
  await archivo.bucket.delete(clave);
  const estaba = await db
    .prepare('SELECT 1 FROM camiones_documentos WHERE acuerdo_id = ? AND subida = ?')
    .bind(a.id, subida)
    .first();
  if (estaba) return false;
  const sigue = await db
    .prepare(`SELECT 1 FROM camiones_acuerdos a WHERE a.id = ? AND ${SQL_ADMITE}`)
    .bind(a.id)
    .first();
  throw new ErrorDatos(
    sigue
      ? 'Ya subiste 5 documentos. Quita uno para agregar otro.'
      : 'Ese flete ya terminó: no se le agregan documentos.',
    'documento',
    409,
  );
}

async function documento(db: D1Database, id: string): Promise<Fila | null> {
  return db
    .prepare(
      `SELECT d.*, a.cliente_id, a.conductor_id, a.estado FROM camiones_documentos d
         JOIN camiones_acuerdos a ON a.id = d.acuerdo_id WHERE d.id = ?`,
    )
    .bind(id)
    .first<Fila>();
}

/** Solo para los dos del flete. Si se canceló, el conductor deja de verlos en ese momento. */
async function documentoDe(db: D1Database, id: string, usuarioId: string): Promise<Fila> {
  const d = await documento(db, id);
  const suyo =
    d?.cliente_id === usuarioId || (d?.conductor_id === usuarioId && d.estado === 'aceptado');
  if (!d || !suyo) throw noEsta();
  return d;
}

export async function quitarDocumento(env: Env, db: D1Database, id: string, clienteId: string) {
  const d = await documento(db, id);
  if (!d) return;
  if (d.cliente_id !== clienteId) throw noEsta();
  // Primero el archivo: si el almacén falla, la fila queda y se puede quitar otra vez.
  await env.BUCKET?.delete(d.clave);
  await db.prepare('DELETE FROM camiones_documentos WHERE id = ?').bind(id).run();
}

/** Sirve el archivo solo a quien ya se comprobó que puede verlo: nunca queda en una caché. */
export async function servirArchivo(
  env: Env,
  d: { clave: string; tipo: string; nombre: string },
): Promise<Response> {
  const archivo = await env.BUCKET?.get(d.clave);
  if (!archivo) throw noEsta();
  const nombre = `${d.nombre}.${d.tipo === PDF ? 'pdf' : d.tipo.slice(6)}`;
  return new Response(archivo.body, {
    headers: {
      'content-type': d.tipo,
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(nombre).replace(/['()*]/g, (x) => `%${x.charCodeAt(0).toString(16)}`)}`,
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex',
    },
  });
}

export const verDocumento = async (env: Env, db: D1Database, id: string, usuarioId: string) =>
  servirArchivo(env, await documentoDe(db, id, usuarioId));

const firma = (d: Fila, vence: string, para: string) =>
  sha256(`${d.secreto}.${d.id}.${vence}.${para}`);

/** La dirección que abre el visor del teléfono: cinco minutos, y solo para quien la pidió. */
export async function enlaceDeDocumento(db: D1Database, id: string, usuarioId: string) {
  const d = await documentoDe(db, id, usuarioId);
  const vence = String(Date.now() + MINUTOS_ENLACE * 60_000);
  const para = d.cliente_id === usuarioId ? 'cliente' : 'conductor';
  return `/datos/camiones/documentos/${d.id}/ver?v=${vence}&p=${para}&f=${await firma(d, vence, para)}`;
}

export async function verConEnlace(
  env: Env,
  db: D1Database,
  id: string,
  q: { v?: string; p?: string; f?: string },
): Promise<Response> {
  const d = await documento(db, id);
  const vale =
    d &&
    /^\d{13}$/.test(q.v ?? '') &&
    Number(q.v) > Date.now() &&
    (q.p === 'cliente' || (q.p === 'conductor' && d.estado === 'aceptado')) &&
    q.f === (await firma(d, q.v ?? '', q.p));
  if (!vale)
    throw new ErrorDatos('Ese enlace ya venció. Ábrelo otra vez desde la app.', undefined, 404);
  return servirArchivo(env, d);
}

/**
 * Se borran solos: 30 días después de entregar, 7 después de cancelarse, y como mucho a los 90 de subidos.
 * Con un problema abierto o en revisión se quedan hasta que el equipo termine.
 */
export async function borrarDocumentosViejos(env: Env, db: D1Database, ahora: Date) {
  const bucket = env.BUCKET;
  if (!bucket) return 0;
  const { results } = await db
    .prepare(
      `SELECT d.id, d.clave FROM camiones_documentos d JOIN camiones_acuerdos a ON a.id = d.acuerdo_id
        WHERE NOT ${SQL_FLETE_EN_REVISION}
          AND (datetime(a.entregado_en) < datetime(?1, '-${DIAS_DOCUMENTOS.entregado} days')
            OR (a.estado = 'cancelado' AND datetime(COALESCE(a.cancelado_en, a.actualizado_en)) < datetime(?1, '-${DIAS_DOCUMENTOS.cancelado} days'))
            OR datetime(d.creado_en) < datetime(?1, '-${DIAS_DOCUMENTOS.maximo} days'))
        LIMIT 100`,
    )
    .bind(ahora.toISOString())
    .all<{ id: string; clave: string }>();
  if (!results.length) return 0;
  await bucket.delete(results.map((d) => d.clave));
  await db.batch(
    results.map((d) => db.prepare('DELETE FROM camiones_documentos WHERE id = ?').bind(d.id)),
  );
  return results.length;
}
