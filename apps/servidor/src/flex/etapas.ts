import { Hono } from 'hono';
import { z } from 'zod';
import { ETAPAS_INTERNACIONALES, type EtapaInternacional } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { guardarFoto } from '../fotoLimpia';
import { MAX_FOTO_BYTES, tipoReal } from '../rutas/fotos';
import {
  actorDeEmpresa,
  conIdempotencia,
  exigirPermiso,
  nuevoIdFlex,
  sentenciaAuditoria,
} from './autorizacion';
import { codigoEscaneado } from './clasificar';

/**
 * C-FLEX-ETAPAS-INTERNACIONALES (21 dic 2026, Richard por Gerencia) — todos los países. La empresa que
 * importa marca las etapas internacionales de sus paquetes («recibido en China», «en tránsito
 * internacional», «en aduana», «salió de aduana», «llegó a Venezuela») y sube la foto del producto:
 * por el panel, por la API y por el CSV. Todo queda en `paquete_eventos`, que la app Divoox del
 * comprador lee (sesión «Flex en la app del cliente», `apps/servidor/src/flexComprador/`).
 *
 * - Una etapa NO cambia el estado del paquete (eso lo hacen la recepción en el centro y la ruta): es un
 *   evento informativo. Cada etapa se anota UNA vez por paquete (idempotencia `etapa:<paquete>:<tipo>`):
 *   marcar dos veces el mismo contenedor no duplica nada.
 * - Se marca por importación, lote, manifiesto o una lista de códigos (seguimiento, etiqueta o la
 *   referencia del sistema de la empresa), hasta 10.000 paquetes por llamada.
 * - La foto del producto va al almacén privado (`flex/producto/<empresa>/<paquete>/<id>`) y queda como
 *   evento `foto_producto` con `{clave}`. Solo la ve el destinatario vinculado (lo sirve la otra sesión).
 */
export const flexEtapas = new Hono<{ Bindings: Env; Variables: Variables }>();

const TOPE_PAQUETES = 10_000;
const TOPE_CODIGOS = 2_000;
const TOPE_ENLACES = 20;
const DIAS_ATRAS = 180;

const esquemaEtapa = z
  .object({
    etapa: z.enum(ETAPAS_INTERNACIONALES),
    importacionId: z.string().min(1).max(64).optional(),
    loteId: z.string().min(1).max(64).optional(),
    manifiestoId: z.string().min(1).max(64).optional(),
    codigos: z.array(z.string().min(1).max(120)).min(1).max(TOPE_CODIGOS).optional(),
    /** Cuándo pasó (si no, ahora). «AAAA-MM-DD» o «AAAA-MM-DD HH:MM», en UTC. */
    fecha: z.string().max(25).optional(),
    ciudad: z.string().trim().max(80).optional(),
    nota: z.string().trim().max(280).optional(),
  })
  .refine(
    (d) =>
      [d.importacionId, d.loteId, d.manifiestoId, d.codigos].filter((x) => x !== undefined)
        .length === 1,
    { message: 'Elige la importación, el lote, el manifiesto o los códigos.' },
  );

/** La fecha de la etapa en el formato de la base, o null si no vale (futuro o muy vieja). */
export function fechaEtapa(texto: string | undefined, ahora = new Date()): string | null {
  if (!texto?.trim()) return ahora.toISOString().slice(0, 19).replace('T', ' ');
  const limpio = texto.trim();
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(limpio.slice(0, 10)) ? limpio.slice(0, 10) : '';
  const resto = limpio.slice(10);
  const hora = resto === '' ? '12:00' : /^[ T]\d{2}:\d{2}$/.test(resto) ? resto.slice(1) : '';
  if (!dia || !hora) return null;
  const f = new Date(`${dia}T${hora}:00Z`);
  if (Number.isNaN(f.getTime())) return null;
  if (f.getTime() > ahora.getTime() + 60 * 60 * 1000) return null;
  if (f.getTime() < ahora.getTime() - DIAS_ATRAS * 86_400_000) return null;
  return f.toISOString().slice(0, 19).replace('T', ' ');
}

/** De dónde salen los paquetes: importación, lote, manifiesto o códigos sueltos. */
function fuenteDe(d: z.infer<typeof esquemaEtapa>): { sql: string; bind: string } {
  if (d.importacionId)
    return {
      sql: 'SELECT p2.id FROM importacion_filas f JOIN paquetes p2 ON p2.envio_id = f.envio_id WHERE f.importacion_id = ?',
      bind: d.importacionId,
    };
  if (d.loteId)
    return { sql: 'SELECT paquete_id FROM lote_paquetes WHERE lote_id = ?', bind: d.loteId };
  if (d.manifiestoId)
    return {
      sql: 'SELECT paquete_id FROM flex_manifiesto_paquetes WHERE manifiesto_id = ?',
      bind: d.manifiestoId,
    };
  const codigos = [...new Set((d.codigos ?? []).map((x) => codigoEscaneado(x).toUpperCase()))];
  return {
    sql: `SELECT p3.id FROM paquetes p3 JOIN envios e3 ON e3.id = p3.envio_id
           WHERE upper(p3.codigo_seguimiento) IN (SELECT value FROM json_each(?1x))
              OR upper(p3.codigo_etiqueta) IN (SELECT value FROM json_each(?1x))
              OR upper(e3.referencia_externa) IN (SELECT value FROM json_each(?1x))`,
    bind: JSON.stringify(codigos),
  };
}

flexEtapas.post('/empresas/:id/etapas', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'paquetes.eventos');
  const d = await leerCuerpo(c, esquemaEtapa);
  const fecha = fechaEtapa(d.fecha);
  if (!fecha)
    throw new ErrorDatos(
      'La fecha no vale: usa AAAA-MM-DD, no puede ser futura ni de hace más de seis meses.',
      'fecha',
    );
  const db = base(c);
  const f = fuenteDe(d);
  // La lista de códigos usa el mismo valor tres veces: se repite el parámetro en orden.
  const veces = d.codigos ? 3 : 1;
  const sqlFuente = f.sql.replaceAll('?1x', '?');
  const binds = Array.from({ length: veces }, () => f.bind);
  const total = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM paquetes p WHERE p.empresa_id = ? AND p.id IN (${sqlFuente})`,
    )
    .bind(actor.empresaId, ...binds)
    .first<{ n: number }>();
  const n = Number(total?.n ?? 0);
  if (!n)
    throw new ErrorDatos(
      d.codigos
        ? 'Ninguno de esos códigos es un paquete de tu empresa.'
        : 'No hay paquetes de tu empresa ahí.',
      undefined,
      404,
    );
  if (n > TOPE_PAQUETES)
    throw new ErrorDatos('Son más de 10.000 paquetes: márcalos por partes.', undefined, 413);
  const metadatos = JSON.stringify({
    ...(d.ciudad ? { ciudad: d.ciudad } : {}),
    ...(d.nota ? { nota: d.nota } : {}),
  });
  return conIdempotencia(c, actor, d, async () => {
    const r = await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO paquete_eventos
             (paquete_id, empresa_id, tipo, actor_id, actor_tipo, idempotencia, metadatos_json, creado_en)
           SELECT p.id, p.empresa_id, ?, ?, ?, 'etapa:' || p.id || ':' || ?, ?, ?
             FROM paquetes p WHERE p.empresa_id = ? AND p.id IN (${sqlFuente})`,
        )
        .bind(
          d.etapa,
          actor.actorId,
          actor.actorTipo,
          d.etapa,
          metadatos === '{}' ? 'null' : metadatos,
          fecha,
          actor.empresaId,
          ...binds,
        ),
      sentenciaAuditoria(db, actor, 'paquete.etapa', d.etapa, {
        paquetes: n,
        fuente: d.importacionId
          ? 'importacion'
          : d.loteId
            ? 'lote'
            : d.manifiestoId
              ? 'manifiesto'
              : 'codigos',
      }),
    ]);
    const marcados = Number(r[0]?.meta.changes ?? 0);
    let noEncontrados: string[] = [];
    if (d.codigos) {
      const { results } = await db
        .prepare(
          `SELECT value AS codigo FROM json_each(?) WHERE value NOT IN (
             SELECT upper(p.codigo_seguimiento) FROM paquetes p WHERE p.empresa_id = ?
             UNION SELECT upper(p.codigo_etiqueta) FROM paquetes p WHERE p.empresa_id = ?
             UNION SELECT upper(e.referencia_externa) FROM envios e WHERE e.empresa_id = ? AND e.referencia_externa IS NOT NULL)
           LIMIT 200`,
        )
        .bind(f.bind, actor.empresaId, actor.empresaId, actor.empresaId)
        .all<{ codigo: string }>();
      noEncontrados = results.map((x) => x.codigo);
    }
    return {
      estado: 200,
      datos: {
        etapa: d.etapa as EtapaInternacional,
        paquetes: n,
        marcados,
        yaEstaban: n - marcados,
        noEncontrados,
      },
    };
  });
});

/** El paquete de la empresa por id o por código (404 si es de otra). */
async function paqueteDeEmpresa(db: D1Database, empresaId: string, idOCodigo: string) {
  const codigo = codigoEscaneado(idOCodigo).toUpperCase();
  const f = await db
    .prepare(
      `SELECT p.id FROM paquetes p JOIN envios e ON e.id = p.envio_id
        WHERE p.empresa_id = ?1 AND (p.id = ?2 OR upper(p.codigo_seguimiento) = ?3
          OR upper(p.codigo_etiqueta) = ?3 OR upper(e.referencia_externa) = ?3)
        LIMIT 1`,
    )
    .bind(empresaId, idOCodigo, codigo)
    .first<{ id: string }>();
  if (!f) throw new ErrorDatos('Ese paquete no existe.', undefined, 404);
  return f.id;
}

/** Guarda la foto del producto y anota el evento `foto_producto`. */
async function guardarFotoProducto(
  env: Env,
  db: D1Database,
  actor: Awaited<ReturnType<typeof actorDeEmpresa>>,
  paqueteId: string,
  bytes: Uint8Array,
  origen: 'panel' | 'enlace',
) {
  if (!bytes.byteLength) throw new ErrorDatos('Falta la foto del producto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const mime = tipoReal(bytes);
  if (!mime) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  if (!env.BUCKET)
    throw new ErrorDatos('El almacén de fotos no está disponible en este momento.', undefined, 503);
  const id = nuevoIdFlex();
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const clave = `flex/producto/${actor.empresaId}/${paqueteId}/${id}.${ext}`;
  await guardarFoto(env.BUCKET, clave, bytes, mime, { cacheControl: 'private, no-store' });
  await db.batch([
    db
      .prepare(
        `INSERT INTO paquete_eventos (paquete_id, empresa_id, tipo, actor_id, actor_tipo, idempotencia, metadatos_json)
         VALUES (?, ?, 'foto_producto', ?, ?, ?, ?)`,
      )
      .bind(
        paqueteId,
        actor.empresaId,
        actor.actorId,
        actor.actorTipo,
        `foto:${paqueteId}:${id}`,
        JSON.stringify({ clave }),
      ),
    sentenciaAuditoria(db, actor, 'paquete.foto_producto', paqueteId, { origen }),
  ]);
  return { fotoId: id };
}

/** Foto del producto de un paquete (la imagen tal cual, JPG, PNG o WebP, hasta 3 MB). */
flexEtapas.post('/empresas/:id/paquetes/:paqueteId/foto-producto', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.crear');
  const db = base(c);
  const paqueteId = await paqueteDeEmpresa(db, actor.empresaId, c.req.param('paqueteId'));
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  const huella = `${bytes.byteLength}:${Array.from(bytes.slice(0, 64)).join('.')}`;
  return conIdempotencia(c, actor, { paqueteId, huella }, async () => ({
    estado: 201,
    datos: await guardarFotoProducto(c.env, db, actor, paqueteId, bytes, 'panel'),
  }));
});

/** Bajar una imagen de un enlace https, con tope de tamaño y de tiempo. */
async function bajarImagen(url: string): Promise<Uint8Array> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ErrorDatos('El enlace de la foto no es válido.', 'url');
  }
  if (u.protocol !== 'https:')
    throw new ErrorDatos('El enlace de la foto tiene que ser https.', 'url');
  const r = await fetch(u.toString(), {
    signal: AbortSignal.timeout(10_000),
    redirect: 'follow',
  }).catch(() => null);
  if (!r?.ok) throw new ErrorDatos('No se pudo bajar la foto de ese enlace.', 'url', 422);
  const largo = Number(r.headers.get('content-length') ?? 0);
  if (largo > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const bytes = new Uint8Array(await r.arrayBuffer());
  return bytes;
}

const esquemaEnlaces = z.object({
  filas: z
    .array(z.object({ codigo: z.string().min(1).max(120), url: z.string().min(8).max(2000) }))
    .min(1)
    .max(TOPE_ENLACES),
});

/**
 * Fotos del producto desde la columna `foto_url` del CSV (o la API): de 20 en 20. Cada fila responde
 * por su cuenta: una foto que no baja no frena las demás.
 */
flexEtapas.post('/empresas/:id/fotos-producto/enlaces', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.crear');
  const d = await leerCuerpo(c, esquemaEnlaces);
  const db = base(c);
  return conIdempotencia(c, actor, d, async () => {
    const resultados: { codigo: string; ok: boolean; error?: string }[] = [];
    for (const fila of d.filas) {
      try {
        const paqueteId = await paqueteDeEmpresa(db, actor.empresaId, fila.codigo);
        const bytes = await bajarImagen(fila.url);
        await guardarFotoProducto(c.env, db, actor, paqueteId, bytes, 'enlace');
        resultados.push({ codigo: fila.codigo, ok: true });
      } catch (x) {
        if (!(x instanceof ErrorDatos)) throw x;
        resultados.push({ codigo: fila.codigo, ok: false, error: x.message });
      }
    }
    return { estado: 200, datos: { resultados } };
  });
});
