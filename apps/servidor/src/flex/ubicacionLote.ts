import { Hono } from 'hono';
import { z } from 'zod';
import { perfilFlex } from '@tumbite/compartido';
import type { Env } from '../env';
import { enviarCorreo } from '../correo';
import { notificar } from '../notificaciones';
import { type Variables, base } from '../sesion';
import { enviarSms } from '../sms';
import { leerCuerpo } from '../validar';
import { actorDeEmpresa, exigirPermiso, sentenciaAuditoria } from './autorizacion';
import { ESTADOS_CERRADOS, enlaceUbicacion, mensajeUbicacion, paisDeEmpresa } from './ubicacion';

/**
 * C-FLEX-UBICACION-LOTE (21 dic 2026, carga que llega de China a todos los estados) — todos los
 * países. Pedir «confirma dónde recibes» a todos los destinatarios de una importación, un lote o un
 * manifiesto de una vez, en vez de envío por envío.
 *
 * - A cada envío sin ubicación confirmada se le arma SU enlace (el mismo de C-FLEX-UBICACION: estable
 *   mientras dure, solo su huella en la base) y se le avisa por los canales que tenga: la app Divoox
 *   si tiene cuenta (notificación), su correo y un mensaje de texto (con los topes y la compuerta de
 *   SMS de cada país). Un envío se avisa UNA sola vez por esta vía (`flex_avisos`), aunque se repita.
 * - Por tandas de 100, reanudable con `despues`. Devuelve también los enlaces con su mensaje, para que
 *   la empresa los mande por su propio WhatsApp si quiere (el panel arma el CSV).
 * - Ajuste por empresa (`config` → `flex_ubicacion_auto:<empresa>`): encendido, se pide solo cuando
 *   el paquete se recibe en el centro del país con su manifiesto. De fábrica sigue al país: encendido donde la ubicación
 *   confirmada es obligatoria (Venezuela) y apagado donde basta la dirección escrita (EE. UU.).
 * - No cambia la regla de C-FLEX-UBICACION: una ruta en Venezuela sigue sin salir con paradas sin
 *   confirmar.
 */
export const flexUbicacionLote = new Hono<{ Bindings: Env; Variables: Variables }>();

const POR_TANDA = 100;
const claveAjuste = (empresaId: string) => `flex_ubicacion_auto:${empresaId}`;

export async function ubicacionAutomatica(db: D1Database, empresaId: string): Promise<boolean> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(claveAjuste(empresaId))
    .first<{ valor: string }>();
  if (f) return f.valor === '1';
  return perfilFlex(await paisDeEmpresa(db, empresaId)).ubicacion === 'confirmada';
}

type Fila = {
  rid: number;
  id: string;
  usuario: string | null;
  correo: string | null;
  telefono: string | null;
  dueno: string;
  codigo: string | null;
  destinatario: string;
};

const TEXTOS = {
  es: {
    titulo: 'Confirma dónde recibes tu paquete',
    asunto: (e: string) => `${e} te envía un paquete: confirma dónde lo recibes`,
  },
  en: {
    titulo: 'Confirm where you get your package',
    asunto: (e: string) => `${e} is sending you a package: confirm where you get it`,
  },
};

/** Arma el enlace de cada envío y avisa a quien recibe. Devuelve los enlaces y cuántos avisos salieron. */
export async function pedirUbicacionEnvios(
  env: Env,
  db: D1Database,
  empresaId: string,
  filas: Fila[],
  sitio: string,
) {
  const enlaces: {
    envioId: string;
    codigoSeguimiento: string;
    destinatario: string;
    url: string;
    mensaje: string;
    whatsapp: string | null;
  }[] = [];
  let avisados = 0;
  for (const f of filas) {
    const enlace = await enlaceUbicacion(env, db, empresaId, f.id, sitio);
    if (!enlace) continue;
    await enlace.guardar.run();
    enlaces.push({
      envioId: f.id,
      codigoSeguimiento: f.codigo ?? '',
      destinatario: f.destinatario,
      url: enlace.url,
      mensaje: enlace.mensaje,
      whatsapp: enlace.whatsapp,
    });
    // Una sola vez por envío por esta vía, aunque se pida otra vez (`flex_avisos`).
    const nuevo = await db
      .prepare(
        'INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo, ruta_id) VALUES (?, ?, ?, NULL)',
      )
      .bind(`d:ubicacion:${f.id}`, f.usuario ?? f.dueno, 'paquete_ubicacion')
      .run();
    if (!nuevo.meta.changes) continue;
    const t = TEXTOS[enlace.idioma];
    let salio = false;
    if (f.usuario) {
      await notificar(env, db, f.usuario, (i) => ({
        titulo: i === 'en' ? TEXTOS.en.titulo : TEXTOS.es.titulo,
        cuerpo: mensajeUbicacion(i, enlace.nombre, enlace.empresa, enlace.url),
        datos: { tipo: 'flex_ubicacion', envioId: f.id, url: enlace.url },
      }))
        .then(() => (salio = true))
        .catch((e: unknown) => console.error('flex: aviso de ubicación', e));
    }
    if (f.correo) {
      salio =
        (await enviarCorreo(env, {
          de: 'hola',
          para: f.correo,
          idioma: enlace.idioma,
          asunto: t.asunto(enlace.empresa),
          texto: enlace.mensaje,
        })
          .then(() => true)
          .catch(() => false)) || salio;
    }
    if (f.telefono) {
      salio =
        (await enviarSms(env, db, {
          usuarioId: f.dueno,
          pedidoId: null,
          tipo: 'flex_ubicacion',
          telefono: f.telefono,
          texto: enlace.mensaje,
        }).catch(() => false)) || salio;
    }
    if (salio) avisados++;
  }
  return { enlaces, avisados };
}

/** Los envíos de una fuente que todavía no tienen la ubicación confirmada ni salieron. */
async function enviosSinUbicacion(
  db: D1Database,
  empresaId: string,
  fuente: { sql: string; bind: string },
  despues: number,
  limite: number,
) {
  const { results } = await db
    .prepare(
      `SELECT e.rowid AS rid, e.id, e.destinatario_usuario_id AS usuario, e.destinatario_correo AS correo,
              e.destinatario_telefono AS telefono, e.destinatario_nombre AS destinatario, m.dueno_id AS dueno,
              (SELECT codigo_seguimiento FROM paquetes WHERE envio_id = e.id ORDER BY rowid LIMIT 1) AS codigo
         FROM envios e JOIN empresas m ON m.id = e.empresa_id
        WHERE e.empresa_id = ? AND e.id IN (${fuente.sql}) AND e.rowid > ?
          AND e.ubicacion_estado != 'confirmada'
          AND NOT EXISTS (SELECT 1 FROM paquetes p WHERE p.envio_id = e.id
                            AND p.estado IN (${ESTADOS_CERRADOS.map(() => '?').join(',')}))
        ORDER BY e.rowid LIMIT ?`,
    )
    .bind(empresaId, fuente.bind, despues, ...ESTADOS_CERRADOS, limite)
    .all<Fila>();
  return results;
}

/**
 * Al recibir el paquete en el centro del país con su manifiesto: si la empresa lo tiene encendido, se
 * pide solo. Es el momento que usan los grandes (DHL, Amazon Shipping): cuando el paquete ya está en
 * el país, no al crear la guía (ficha docs/investigaciones-rea/2026-12-21-confirmar-ubicacion-por-lote.md).
 */
export async function pedirUbicacionAlLlegar(
  env: Env,
  db: D1Database,
  empresaId: string,
  envioIds: string[],
  sitio: string,
) {
  if (!envioIds.length || !(await ubicacionAutomatica(db, empresaId))) return 0;
  const filas = await enviosSinUbicacion(
    db,
    empresaId,
    { sql: 'SELECT value FROM json_each(?)', bind: JSON.stringify(envioIds) },
    0,
    envioIds.length,
  );
  return (await pedirUbicacionEnvios(env, db, empresaId, filas, sitio)).avisados;
}

const esquemaLote = z
  .object({
    importacionId: z.string().uuid().optional(),
    loteId: z.string().uuid().optional(),
    manifiestoId: z.string().uuid().optional(),
    despues: z.number().int().min(0).default(0),
  })
  .refine((d) => [d.importacionId, d.loteId, d.manifiestoId].filter(Boolean).length === 1, {
    message: 'Elige la importación, el lote o el manifiesto.',
  });

flexUbicacionLote.post('/empresas/:id/ubicacion-lote', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.crear');
  const d = await leerCuerpo(c, esquemaLote);
  const db = base(c);
  // Cada fuente se busca DENTRO de la empresa (la consulta de abajo vuelve a filtrar por empresa).
  const fuente = d.importacionId
    ? {
        sql: 'SELECT envio_id FROM importacion_filas WHERE importacion_id = ? AND envio_id IS NOT NULL',
        bind: d.importacionId,
      }
    : d.loteId
      ? {
          sql: 'SELECT p.envio_id FROM lote_paquetes lp JOIN paquetes p ON p.id = lp.paquete_id WHERE lp.lote_id = ?',
          bind: d.loteId,
        }
      : {
          sql: 'SELECT p.envio_id FROM flex_manifiesto_paquetes mp JOIN paquetes p ON p.id = mp.paquete_id WHERE mp.manifiesto_id = ?',
          bind: d.manifiestoId ?? '',
        };
  const filas = await enviosSinUbicacion(db, actor.empresaId, fuente, d.despues, POR_TANDA + 1);
  const tanda = filas.slice(0, POR_TANDA);
  const r = await pedirUbicacionEnvios(
    c.env,
    db,
    actor.empresaId,
    tanda,
    new URL(c.req.url).origin,
  );
  if (tanda.length)
    await sentenciaAuditoria(db, actor, 'envio.ubicacion_lote', actor.empresaId, {
      enlaces: r.enlaces.length,
      avisados: r.avisados,
    }).run();
  return c.json({
    procesados: r.enlaces.length,
    avisados: r.avisados,
    enlaces: r.enlaces,
    siguiente: filas.length > POR_TANDA ? (tanda.at(-1)?.rid ?? null) : null,
  });
});

flexUbicacionLote.get('/empresas/:id/ubicacion-lote/ajuste', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'envios.ver');
  const db = base(c);
  const pais = await paisDeEmpresa(db, actor.empresaId);
  return c.json({
    automatico: await ubicacionAutomatica(db, actor.empresaId),
    deFabrica: perfilFlex(pais).ubicacion === 'confirmada',
  });
});

flexUbicacionLote.put('/empresas/:id/ubicacion-lote/ajuste', async (c) => {
  const actor = await actorDeEmpresa(c, c.req.param('id'));
  exigirPermiso(actor, 'empresa.editar');
  const d = await leerCuerpo(c, z.object({ automatico: z.boolean() }));
  const db = base(c);
  await db.batch([
    db
      .prepare(
        "INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
      )
      .bind(claveAjuste(actor.empresaId), d.automatico ? '1' : '0'),
    sentenciaAuditoria(db, actor, 'empresa.ubicacion_automatica', actor.empresaId, {
      automatico: d.automatico,
    }),
  ]);
  return c.json({ automatico: d.automatico });
});
