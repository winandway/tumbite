import { MAX_ADJUNTO_BYTES, tipoAdjunto } from '../adjuntosTicket';
import { TOPE_CAPTURAS_DIA, contarDelDia } from '../camila/modelo';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';

/**
 * C-CASOS-SOPORTE-CAPTURAS (25 dic 2026, revisión del dueño del módulo de Camila) — todos los países.
 * Las capturas que una gerencia manda por correo dentro de su caso se guardan CON el caso: al Gerente
 * se le pide «mándanos la captura del pago», y esa captura no se puede perder en silencio. Solo
 * imágenes de verdad (por sus bytes), hasta dos por correo, con el mismo tope diario de capturas de
 * soporte. Nunca son públicas: las ve el equipo y quien pidió el caso, cada uno con su sesión.
 */
/** Lo que reenvía el Worker de correo: dos imágenes por correo (apps/tiempo-real/src/correoEntrante.ts). */
export const CAPTURAS_POR_CORREO = 2;
export type AdjuntoQueEntra = { nombre?: string; tipo?: string; base64: string };
type Imagen = { bytes: Uint8Array; tipo: string; nombre: string };
export type AdjuntoDeCaso = {
  id: string;
  nota_id: string;
  tipo: string;
  nombre: string;
  creado_en: string;
};

/** Las imágenes de verdad que trae el correo y cuántos archivos no lo son (o pesan demasiado). */
export function imagenesDe(adjuntos: AdjuntoQueEntra[] | undefined) {
  const imagenes: Imagen[] = [];
  let otros = 0;
  for (const a of (adjuntos ?? []).slice(0, 8)) {
    // base64: cuatro letras son tres bytes. Se mide ANTES de decodificar.
    if (!a.base64 || a.base64.length > (MAX_ADJUNTO_BYTES * 4) / 3 + 8) {
      otros++;
      continue;
    }
    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(a.base64), (ch) => ch.charCodeAt(0));
    } catch {
      otros++;
      continue;
    }
    const tipo = tipoAdjunto(bytes);
    if (!tipo || imagenes.length >= CAPTURAS_POR_CORREO) {
      otros++;
      continue;
    }
    imagenes.push({
      bytes,
      tipo,
      nombre: (a.nombre ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80),
    });
  }
  return { imagenes, otros };
}

/** Guarda las imágenes con su nota. Devuelve cuántas quedaron: las que no, se le dicen a la persona. */
export async function guardarCapturas(
  env: Pick<Env, 'BUCKET'>,
  db: D1Database,
  casoId: string,
  notaId: string,
  imagenes: Imagen[],
) {
  if (!env.BUCKET) return 0;
  let guardadas = 0;
  for (const img of imagenes) {
    if (!(await contarDelDia(db, 'capturas', TOPE_CAPTURAS_DIA))) break;
    const id = nuevoId();
    const clave = `casos-soporte/${casoId}/${id}`;
    try {
      await guardarFoto(env.BUCKET, clave, img.bytes, img.tipo, {
        cacheControl: 'private, no-store',
      });
      await db
        .prepare(
          'INSERT INTO casos_soporte_adjuntos (id, caso_id, nota_id, clave, tipo, nombre) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(id, casoId, notaId, clave, img.tipo, img.nombre)
        .run();
      guardadas++;
    } catch (e) {
      console.error('casos de soporte: una captura no se pudo guardar', String(e));
    }
  }
  return guardadas;
}

export async function adjuntosDeCaso(db: D1Database, casoId: string) {
  const { results } = await db
    .prepare(
      'SELECT id, nota_id, tipo, nombre, creado_en FROM casos_soporte_adjuntos WHERE caso_id = ? ORDER BY creado_en, rowid LIMIT 60',
    )
    .bind(casoId)
    .all<AdjuntoDeCaso>();
  return results;
}

/** El archivo de una captura de ESE caso (nunca de otro), o null. */
export async function archivoDeCaptura(
  env: Pick<Env, 'BUCKET'>,
  db: D1Database,
  casoId: string,
  id: string,
) {
  const a = await db
    .prepare('SELECT clave, tipo FROM casos_soporte_adjuntos WHERE id = ? AND caso_id = ?')
    .bind(id, casoId)
    .first<{ clave: string; tipo: string }>();
  const archivo = a && env.BUCKET ? await env.BUCKET.get(a.clave) : null;
  return a && archivo ? { cuerpo: archivo.body, tipo: a.tipo } : null;
}

/** Lo que la IA mira de cada mensaje: como mucho estas capturas, y ninguna más pesada que esto. */
export const CAPTURAS_PARA_LEER = 3;
const PESO_PARA_LEER = 4 * 1024 * 1024;
const SE_LEEN = new Set(['image/jpeg', 'image/png', 'image/webp']);

function enBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * C-CASOS-SOPORTE-SOLO: las capturas de esos mensajes, para que la IA las mire. `sinLeer` si alguna no se
 * pudo (otro formato, muy pesada, un archivo que no quedó guardado): entonces la respuesta no sale sola.
 */
export async function capturasParaLeer(
  env: Pick<Env, 'BUCKET'>,
  db: D1Database,
  casoId: string,
  notas: { id: string; texto: string }[],
) {
  const imagenes: { inlineData: { mimeType: string; data: string } }[] = [];
  if (!notas.length) return { imagenes, sinLeer: false };
  const { results } = await db
    .prepare(
      `SELECT clave, tipo FROM casos_soporte_adjuntos
        WHERE caso_id = ? AND nota_id IN (SELECT value FROM json_each(?)) ORDER BY creado_en DESC, rowid DESC LIMIT 12`,
    )
    .bind(casoId, JSON.stringify(notas.map((n) => n.id)))
    .all<{ clave: string; tipo: string }>();
  // El correo dice cuántos archivos traía: si quedaron menos, falta uno.
  const traia = notas.reduce((n, x) => {
    const m = /\(Traía (un|\d+) archivos? adjuntos?\.\)\s*$/.exec(x.texto);
    return n + (m ? (m[1] === 'un' ? 1 : Number(m[1])) : 0);
  }, 0);
  let sinLeer = results.length < traia;
  for (const a of results) {
    const archivo =
      SE_LEEN.has(a.tipo) && imagenes.length < CAPTURAS_PARA_LEER && env.BUCKET
        ? await env.BUCKET.get(a.clave)
        : null;
    if (!archivo || archivo.size > PESO_PARA_LEER) {
      sinLeer = true;
      continue;
    }
    imagenes.unshift({
      inlineData: { mimeType: a.tipo, data: enBase64(new Uint8Array(await archivo.arrayBuffer())) },
    });
  }
  return { imagenes, sinLeer };
}
