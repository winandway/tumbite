import { TUTORIALES, VIDEO_TUTORIAL, tutorialPorId } from '@tumbite/compartido';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import {
  diaDe,
  direccionMedia,
  huella,
  juzgarVideo,
  olvidarCacheTutoriales,
  revisarMp4,
  tutorialPublico,
  videosSubidos,
} from '../tutoriales';
import { ErrorDatos, leerCuerpo } from '../validar';
import { tipoReal } from './fotos';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026) — todos los países. Los tutoriales del «Manual de arranque»: lo
 * que leen las apps y Docs (público, solo lee), los contadores (una escritura al abrir y una al
 * terminar) y la subida del video y su carátula desde el panel del equipo. Lógica en `../tutoriales.ts`.
 */
export const tutoriales = new Hono<{ Bindings: Env; Variables: Variables }>();

const idiomaDe = (q: string | undefined) => (q === 'es' ? 'es' : 'en');

function tutorialDe(id: string) {
  const t = tutorialPorId(id);
  if (!t) throw new ErrorDatos('Ese tutorial no existe.', undefined, 404);
  return t;
}

function almacen(env: Env): R2Bucket {
  if (!env.BUCKET)
    throw new ErrorDatos(
      'El almacén de videos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  return env.BUCKET;
}

// ───────────────────────────── Público ─────────────────────────────

/** GET /datos/tutoriales?app=cliente&idioma=es — los tutoriales de una app, con su video si ya está. */
tutoriales.get('/tutoriales', async (c) => {
  const idioma = idiomaDe(c.req.query('idioma'));
  const app = c.req.query('app');
  const videos = await videosSubidos(base(c));
  const lista = TUTORIALES.filter((t) => !app || t.app === app)
    .map((t) => tutorialPublico(t.id, idioma, videos))
    .filter((t) => t !== null);
  c.header('cache-control', 'public, max-age=60');
  return c.json({ tutoriales: lista });
});

/** GET /datos/tutoriales/:id?idioma=es — un tutorial (lo abre el reproductor de la app y de Docs). */
tutoriales.get('/tutoriales/:id', async (c) => {
  const t = tutorialDe(c.req.param('id'));
  const r = tutorialPublico(t.id, idiomaDe(c.req.query('idioma')), await videosSubidos(base(c)));
  c.header('cache-control', 'public, max-age=60');
  return c.json({ tutorial: r });
});

/**
 * POST /datos/tutoriales/:id/evento { evento: 'abrio' | 'termino', idioma } — el reproductor lo manda
 * UNA vez al abrir y UNA vez al terminar. Un tutorial sin video no cuenta nada.
 */
tutoriales.post('/tutoriales/:id/evento', limiteIntentos(20, 60_000), async (c) => {
  const t = tutorialDe(c.req.param('id'));
  const d = await leerCuerpo(
    c,
    z.object({ evento: z.enum(['abrio', 'termino']), idioma: z.enum(['es', 'en']) }),
  );
  const db = base(c);
  const videos = await videosSubidos(db);
  if (!videos.some((v) => v.tutorial === t.id && v.idioma === d.idioma))
    return c.json({ ok: false }, 409);
  const abiertos = d.evento === 'abrio' ? 1 : 0;
  await db
    .prepare(
      `INSERT INTO tutoriales_vistas (dia, tutorial, idioma, abiertos, terminados) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (dia, tutorial, idioma) DO UPDATE SET abiertos = abiertos + excluded.abiertos,
         terminados = terminados + excluded.terminados`,
    )
    .bind(diaDe(Date.now()), t.id, d.idioma, abiertos, 1 - abiertos)
    .run();
  return c.json({ ok: true });
});

// ───────────────────────────── Equipo (panel) ─────────────────────────────

/** Los tutoriales con su video de cada idioma y sus contadores de los últimos 30 días. */
tutoriales.get('/admin/tutoriales', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  olvidarCacheTutoriales();
  const desde = diaDe(Date.now() - 29 * 86_400_000);
  const [videos, vistas] = await Promise.all([
    videosSubidos(db),
    db
      .prepare(
        `SELECT tutorial, idioma, SUM(abiertos) AS abiertos, SUM(terminados) AS terminados
         FROM tutoriales_vistas WHERE dia >= ? GROUP BY tutorial, idioma`,
      )
      .bind(desde)
      .all<{ tutorial: string; idioma: string; abiertos: number; terminados: number }>(),
  ]);
  const res = c.json({
    tutoriales: TUTORIALES.map((t) => ({
      id: t.id,
      app: t.app,
      titulo: t.titulo,
      boton: t.boton,
      accion: t.accion,
      idiomas: Object.fromEntries(
        (['es', 'en'] as const).map((idioma) => {
          const v = videos.find((x) => x.tutorial === t.id && x.idioma === idioma);
          const n = vistas.results.find((x) => x.tutorial === t.id && x.idioma === idioma);
          return [
            idioma,
            {
              video: v
                ? {
                    url: direccionMedia(v.archivo),
                    portada: direccionMedia(v.portada),
                    bytes: v.bytes,
                    segundos: v.segundos,
                    ancho: v.ancho,
                    alto: v.alto,
                    subidoEn: v.subidoEn,
                  }
                : null,
              abiertos: Number(n?.abiertos ?? 0),
              terminados: Number(n?.terminados ?? 0),
            },
          ];
        }),
      ),
    })),
    limites: VIDEO_TUTORIAL,
    almacen: Boolean(c.env.BUCKET),
  });
  res.headers.set('cache-control', 'private, no-store');
  return res;
});

const idiomaAdmin = (q: string | undefined) => {
  if (q !== 'es' && q !== 'en') throw new ErrorDatos('Elige el idioma del video.', 'idioma', 400);
  return q;
};

/** Sube (o cambia) el video de un idioma. El cuerpo es el MP4 tal cual. */
tutoriales.post('/admin/tutoriales/:id/video', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'admin');
  const t = tutorialDe(c.req.param('id'));
  const idioma = idiomaAdmin(c.req.query('idioma'));
  const largo = Number(c.req.header('content-length') ?? 0);
  if (largo > VIDEO_TUTORIAL.maxBytes)
    throw new ErrorDatos(
      `El video pesa demasiado. El máximo es ${Math.round(VIDEO_TUTORIAL.maxBytes / 1024 / 1024)} MB.`,
      'video',
      413,
    );
  const bucket = almacen(c.env);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ningún video.', 'video', 400);
  const r = revisarMp4(bytes);
  const juicio = juzgarVideo(bytes.byteLength, r);
  if (juicio.error)
    throw new ErrorDatos(
      juicio.error,
      'video',
      bytes.byteLength > VIDEO_TUTORIAL.maxBytes ? 413 : 422,
    );
  const archivo = `${t.id}-${idioma}-${await huella(bytes)}.mp4`;
  await bucket.put(`tutoriales/${archivo}`, bytes, {
    httpMetadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=31536000, immutable' },
  });
  const db = base(c);
  const antes = await db
    .prepare('SELECT archivo FROM tutoriales_videos WHERE tutorial = ? AND idioma = ?')
    .bind(t.id, idioma)
    .first<{ archivo: string }>();
  await db
    .prepare(
      `INSERT INTO tutoriales_videos (tutorial, idioma, archivo, bytes, segundos, ancho, alto, subido_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (tutorial, idioma) DO UPDATE SET archivo = excluded.archivo, bytes = excluded.bytes,
         segundos = excluded.segundos, ancho = excluded.ancho, alto = excluded.alto,
         subido_por = excluded.subido_por, subido_en = datetime('now')`,
    )
    .bind(
      t.id,
      idioma,
      archivo,
      bytes.byteLength,
      r?.segundos ?? 0,
      r?.ancho ?? 0,
      r?.alto ?? 0,
      u.id,
    )
    .run();
  // El video de antes ya no lo usa nadie (su dirección cambió con la huella).
  if (antes?.archivo && antes.archivo !== archivo)
    await bucket.delete(`tutoriales/${antes.archivo}`);
  olvidarCacheTutoriales();
  return c.json({ ok: true, url: direccionMedia(archivo), avisos: juicio.avisos }, 201);
});

/** La carátula del video de un idioma: lo primero que se ve mientras el video carga. */
tutoriales.post('/admin/tutoriales/:id/portada', limiteIntentos(20, 60_000), async (c) => {
  exigir(c, 'admin');
  const t = tutorialDe(c.req.param('id'));
  const idioma = idiomaAdmin(c.req.query('idioma'));
  const bucket = almacen(c.env);
  const db = base(c);
  const fila = await db
    .prepare('SELECT portada FROM tutoriales_videos WHERE tutorial = ? AND idioma = ?')
    .bind(t.id, idioma)
    .first<{ portada: string }>();
  if (!fila)
    throw new ErrorDatos(
      'Sube primero el video de este idioma y después su carátula.',
      'portada',
      409,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna imagen.', 'portada', 400);
  if (bytes.byteLength > VIDEO_TUTORIAL.maxPortadaBytes)
    throw new ErrorDatos(
      `La carátula pesa demasiado. El máximo es ${Math.round(VIDEO_TUTORIAL.maxPortadaBytes / 1024)} KB: guárdala como WebP o JPG.`,
      'portada',
      413,
    );
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube la carátula en JPG, PNG o WebP.', 'portada', 415);
  const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg';
  const portada = `${t.id}-${idioma}-${await huella(bytes)}.${ext}`;
  await bucket.put(`tutoriales/${portada}`, bytes, {
    httpMetadata: { contentType: tipo, cacheControl: 'public, max-age=31536000, immutable' },
  });
  await db
    .prepare('UPDATE tutoriales_videos SET portada = ? WHERE tutorial = ? AND idioma = ?')
    .bind(portada, t.id, idioma)
    .run();
  if (fila.portada && fila.portada !== portada) await bucket.delete(`tutoriales/${fila.portada}`);
  olvidarCacheTutoriales();
  return c.json({ ok: true, url: direccionMedia(portada) }, 201);
});

/** Quita el video de un idioma: los banners que llevan a él dejan de salir en ese idioma. */
tutoriales.delete('/admin/tutoriales/:id/video', async (c) => {
  exigir(c, 'admin');
  const t = tutorialDe(c.req.param('id'));
  const idioma = idiomaAdmin(c.req.query('idioma'));
  const db = base(c);
  const fila = await db
    .prepare('SELECT archivo, portada FROM tutoriales_videos WHERE tutorial = ? AND idioma = ?')
    .bind(t.id, idioma)
    .first<{ archivo: string; portada: string }>();
  if (!fila) throw new ErrorDatos('Ese idioma no tiene video.', undefined, 404);
  await db
    .prepare('DELETE FROM tutoriales_videos WHERE tutorial = ? AND idioma = ?')
    .bind(t.id, idioma)
    .run();
  if (c.env.BUCKET) {
    await c.env.BUCKET.delete(`tutoriales/${fila.archivo}`);
    if (fila.portada) await c.env.BUCKET.delete(`tutoriales/${fila.portada}`);
  }
  olvidarCacheTutoriales();
  return c.json({ ok: true });
});
