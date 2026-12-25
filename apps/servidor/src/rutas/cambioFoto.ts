import { leerCamisa } from '../fotoCamisa';
import { avisoSinCamisa, permisoIaVigente } from '../verificacionIa';
import { Hono } from 'hono';
import { z } from 'zod';
import { TAMANOS_FOTO, medidasWebp } from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { guardarFoto } from '../fotoLimpia';
import { notificar } from '../notificaciones';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import { cumplirPedidos } from '../pedidosReemplazo';

/**
 * C-CAMBIAR-FOTO-PERFIL (10 dic 2026, Richard) — todos los países. El conductor aprobado toma una foto
 * nueva con la cámara y queda PENDIENTE: no se toca su verificación, sigue trabajando y se sigue
 * viendo la vieja. El equipo ve las dos y la aprueba (la nueva y su miniatura pasan a ser la de
 * perfil) o la rechaza con motivo. La vieja se conserva como evidencia. Una pendiente a la vez.
 */
export const cambioFoto = new Hono<{ Bindings: Env; Variables: Variables }>();

/** La miniatura que ve el pasajero (C-FOTO-CONDUCTOR-MINIATURA): WebP, con su lado y peso máximos. */
export function esMiniatura(bytes: Uint8Array): boolean {
  const regla = TAMANOS_FOTO.miniatura;
  const medidas = tipoReal(bytes) === 'image/webp' ? medidasWebp(bytes) : null;
  return Boolean(
    medidas &&
    Math.max(medidas.ancho, medidas.alto) <= regla.lado &&
    bytes.byteLength <= regla.maxBytes,
  );
}

/** Cierra la solicitud que esperaba cuando soporte libera la foto: ya no corresponde. */
export async function cerrarCambioPendiente(db: D1Database, usuarioId: string, adminId: string) {
  await db
    .prepare(
      `UPDATE cambios_foto SET estado = 'rechazada', motivo = 'Soporte pidió verificar de nuevo.',
         decidida_en = datetime('now'), decidida_por = ? WHERE usuario_id = ? AND estado = 'pendiente'`,
    )
    .bind(adminId, usuarioId)
    .run();
}

function almacen(env: Env): R2Bucket {
  if (!env.BUCKET)
    throw new ErrorDatos(
      'El almacén no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  return env.BUCKET;
}

const YA_HAY_UNA = () =>
  new ErrorDatos('Ya tienes una foto en revisión. Te avisamos cuando la veamos.', 'foto', 409);

async function perfilAprobado(db: D1Database, usuarioId: string) {
  return db
    .prepare(
      "SELECT selfie, selfie_miniatura FROM kyc WHERE usuario_id = ? AND estado = 'aprobado' AND selfie IS NOT NULL",
    )
    .bind(usuarioId)
    .first<{ selfie: string; selfie_miniatura: string | null }>();
}

/** La última solicitud del conductor, para decirle en qué va (o por qué no se aceptó). */
cambioFoto.get('/kyc/foto-perfil/cambio', async (c) => {
  const u = exigir(c, 'repartidor');
  const f = await base(c)
    .prepare(
      `SELECT estado, motivo, pedida_en AS pedidaEn, decidida_en AS decididaEn FROM cambios_foto
        WHERE usuario_id = ? ORDER BY pedida_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(u.id)
    .first<{ estado: string; motivo: string; pedidaEn: string; decididaEn: string | null }>();
  return c.json({ cambio: f ?? null });
});

/** La foto nueva, tomada con la cámara. No cambia nada hasta que el equipo la apruebe. */
cambioFoto.post('/kyc/foto-perfil/cambio', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const perfil = await perfilAprobado(db, u.id);
  if (!perfil)
    throw new ErrorDatos(
      'Podrás cambiar tu foto cuando tu verificación esté aprobada.',
      'foto',
      409,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  const pendiente = await db
    .prepare("SELECT 1 FROM cambios_foto WHERE usuario_id = ? AND estado = 'pendiente'")
    .bind(u.id)
    .first();
  if (pendiente) throw YA_HAY_UNA();
  const clave = `kyc/${u.id}/selfie-${nuevoId()}`;
  // C-FOTO-CON-CAMISA: la foto nueva pasa por la misma lectura de la cara. Sin camisa no se acepta
  // (se repite, con un mensaje amable); con duda, el equipo la ve marcada.
  const ingles = u.idioma === 'en' || /^en\b/i.test(c.req.header('accept-language') ?? '');
  const leida = (await permisoIaVigente(db, u.id))
    ? await leerCamisa(c.env, db, {
        usuarioId: u.id,
        clave,
        imagen: { bytes, mime: tipo },
        ingles,
      })
    : null;
  if (leida?.sinCamisa === 'si') throw new ErrorDatos(avisoSinCamisa(ingles), 'foto', 422);
  // Es la cara que se compara con el documento: evidencia, se guarda el original (carpeta privada).
  await guardarFoto(almacen(c.env), clave, bytes, tipo, {
    cacheControl: 'private, no-store',
    conservarOriginal: 'evidencia',
  });
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO cambios_foto (id, usuario_id, clave, clave_anterior, miniatura_anterior)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(nuevoId(), u.id, clave, perfil.selfie, perfil.selfie_miniatura)
    .run();
  if (!r.meta.changes) throw YA_HAY_UNA();
  return c.json({ ok: true, url: clave }, 201);
});

/** Las fotos nuevas que esperan una decisión, la que más lleva primero. */
cambioFoto.get('/admin/cambios-foto', async (c) => {
  exigir(c, 'admin');
  const alcance = alcanceObjetoSql(accesoDe(c), 'persona', 'f.usuario_id');
  const { results } = await base(c)
    .prepare(
      `SELECT f.id AS cambioId, f.usuario_id AS id, u.nombre, u.es_prueba AS esPrueba,
              d.codigo, f.pedida_en AS pedidaEn, u.idioma AS idioma,
              -- C-FOTO-CON-CAMISA: lo que vio la lectura en la foto nueva (duda = marcada).
              (SELECT resultado FROM fotos_camisa x WHERE x.clave = f.clave) AS camisa,
              -- C-TARJETA-POR-CASO: la ciudad del conductor, para la tarjeta y el filtro.
              COALESCE((SELECT nombre FROM zonas WHERE id = d.zona_base_id), (SELECT nombre FROM zonas WHERE id = d.zona_id)) AS ciudad
         FROM cambios_foto f JOIN usuarios u ON u.id = f.usuario_id
         LEFT JOIN repartidores d ON d.usuario_id = f.usuario_id
        WHERE f.estado = 'pendiente'${alcance.sql}
        ORDER BY f.pedida_en LIMIT 50`,
    )
    .bind(...alcance.valores)
    .all<{ cambioId: string; id: string; esPrueba: number; camisa: string | null }>();
  return c.json({
    cambios: results.map(({ camisa, ...r }) => ({
      ...r,
      esPrueba: Number(r.esPrueba) === 1,
      posibleSinCamisa: camisa === 'si' || camisa === 'duda',
    })),
  });
});

/** Las dos fotos de la solicitud pendiente, lado a lado. Solo el equipo. */
cambioFoto.get('/admin/kyc/:id/cambio-foto/:cual', async (c) => {
  exigir(c, 'admin');
  const cual = c.req.param('cual');
  if (cual !== 'anterior' && cual !== 'nueva')
    throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  const f = await base(c)
    .prepare(
      "SELECT clave, clave_anterior FROM cambios_foto WHERE usuario_id = ? AND estado = 'pendiente'",
    )
    .bind(c.req.param('id'))
    .first<{ clave: string; clave_anterior: string }>();
  const obj = f ? await almacen(c.env).get(cual === 'nueva' ? f.clave : f.clave_anterior) : null;
  if (!obj) throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-robots-tag', 'noindex');
  return new Response(obj.body, { headers });
});

const esquemaDecision = z.object({
  cambioId: z.string().min(1).max(60),
  decision: z.enum(['aprobar', 'rechazar']),
  motivo: z.string().trim().max(300).default(''),
  /** La miniatura WebP que hace el navegador del equipo, en base64 (un Worker no reduce fotos). */
  miniatura: z.string().max(80_000).default(''),
});

const YA_DECIDIDA = () =>
  new ErrorDatos('Esa solicitud ya se decidió o cambió. Vuelve a cargar.', undefined, 409);

function deBase64(texto: string): Uint8Array {
  try {
    return Uint8Array.from(atob(texto), (x) => x.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
}

cambioFoto.post('/admin/kyc/:id/cambio-foto', async (c) => {
  const admin = exigir(c, 'admin');
  const { cambioId, decision, motivo, miniatura } = await leerCuerpo(c, esquemaDecision);
  const db = base(c);
  const id = c.req.param('id');
  const cambio = await db
    .prepare(
      "SELECT clave, clave_anterior FROM cambios_foto WHERE id = ? AND usuario_id = ? AND estado = 'pendiente'",
    )
    .bind(cambioId, id)
    .first<{ clave: string; clave_anterior: string }>();
  if (!cambio) throw YA_DECIDIDA();
  const auditar = (accion: string, estado: string) =>
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM cambios_foto WHERE id = ? AND estado = ? AND decidida_por = ?)`,
      )
      .bind(
        admin.id,
        accion,
        `kyc:${id}`,
        JSON.stringify({ foto: cambio.clave_anterior }),
        JSON.stringify({ foto: cambio.clave, motivo }),
        cambioId,
        estado,
        admin.id,
      );

  if (decision === 'rechazar') {
    if (motivo.length < 5) throw new ErrorDatos('Escribe el motivo.', 'motivo', 422);
    const [r] = await db.batch([
      db
        .prepare(
          `UPDATE cambios_foto SET estado = 'rechazada', motivo = ?, decidida_en = datetime('now'),
             decidida_por = ? WHERE id = ? AND estado = 'pendiente'`,
        )
        .bind(motivo, admin.id, cambioId),
      auditar('foto_perfil_rechazada', 'rechazada'),
    ]);
    if (!r?.meta.changes) throw YA_DECIDIDA();
    await notificar(c.env, db, { id, app: 'repartidor' }, (i) => ({
      titulo: i === 'en' ? 'Your new photo was not accepted' : 'Tu foto nueva no se aceptó',
      cuerpo:
        i === 'en'
          ? `Reason: ${motivo} Your current photo stays.`
          : `Motivo: ${motivo} Se queda tu foto actual.`,
      datos: { tipo: 'foto_perfil' },
    }));
    return c.json({ ok: true });
  }

  const bytes = deBase64(miniatura);
  if (!esMiniatura(bytes))
    throw new ErrorDatos('Esa miniatura no cumple las medidas.', 'foto', 422);
  const perfil = await perfilAprobado(db, id);
  if (!perfil || perfil.selfie !== cambio.clave_anterior) throw YA_DECIDIDA();
  const mini = `kyc/${id}/selfie-s-${nuevoId()}.webp`;
  await guardarFoto(almacen(c.env), mini, bytes, 'image/webp', {
    cacheControl: 'private, no-store',
  });
  // Todo en un lote: la foto de perfil, la solicitud y el registro cambian juntos o no cambia nada.
  const [r] = await db.batch([
    db
      .prepare(
        `UPDATE kyc SET selfie = ?, selfie_miniatura = ? WHERE usuario_id = ? AND estado = 'aprobado'
           AND selfie = ? AND EXISTS (SELECT 1 FROM cambios_foto WHERE id = ? AND estado = 'pendiente')`,
      )
      .bind(cambio.clave, mini, id, cambio.clave_anterior, cambioId),
    db
      .prepare(
        `UPDATE cambios_foto SET estado = 'aprobada', miniatura = ?, miniatura_anterior = ?,
           decidida_en = datetime('now'), decidida_por = ?
         WHERE id = ? AND estado = 'pendiente' AND EXISTS (SELECT 1 FROM kyc WHERE usuario_id = ? AND selfie = ?)`,
      )
      .bind(mini, perfil.selfie_miniatura, admin.id, cambioId, id, cambio.clave),
    auditar('foto_perfil_aprobada', 'aprobada'),
  ]);
  if (!r?.meta.changes) throw YA_DECIDIDA();
  // C-PEDIDO-SE-CIERRA: la foto nueva aprobada atiende la cara que el equipo había pedido de nuevo.
  await cumplirPedidos(db, id, 'selfie');
  await notificar(c.env, db, { id, app: 'repartidor' }, (i) => ({
    titulo: i === 'en' ? 'Your new profile photo is live' : 'Tu foto nueva ya es tu foto de perfil',
    cuerpo:
      i === 'en'
        ? 'Customers and riders now see your new photo.'
        : 'Los clientes y pasajeros ya ven tu foto nueva.',
    datos: { tipo: 'foto_perfil' },
  }));
  return c.json({ ok: true });
});
