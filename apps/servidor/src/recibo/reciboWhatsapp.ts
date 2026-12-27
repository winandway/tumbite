import { datosPais } from '@tumbite/compartido';
import { esOmitido, exigirAutorizado } from '../destinosDePruebas';
import { z } from 'zod';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { telefonoE164 } from '../sms';
import { contarEnTodas } from '../topesGlobales';
import { proveedorWhatsapp, whatsappDestinoPermitido, whatsappEncendido } from '../whatsapp';
import {
  AVISO,
  type PlantillaAviso,
  envioAvisoEnMeta,
  plantillaAviso,
  textoAviso,
} from '../whatsappPlantillasAvisos';

/**
 * C-RECIBO-VIAJE, paso 2 (26 dic 2026) — todos los países, apagado en todos hasta encenderlo. El
 * «Recibo de viaje» por WhatsApp, solo cuando el pasajero lo pidió.
 *
 * Aquí vive lo que decide si se puede ofrecer (y mandar) y el envío a Meta:
 * - APAGADO de fábrica, con interruptor y tope diario por país (`config`, clave `recibo_whatsapp`; el
 *   equipo lo cambia en Configuración). Unos ajustes ilegibles cuentan como apagado.
 * - Donde la ley ya manda el recibo por correo (`reciboPorCorreoSiempre`: EE. UU.) no se enciende.
 * - Solo al celular CONFIRMADO de la propia cuenta: nadie escribe otro número.
 * - Solo con la plantilla aprobada por Meta como utilidad, en el idioma de la persona.
 * - Al llegar al tope del día (UTC, como los demás topes) deja de ofrecerse hasta el día siguiente.
 */
export const CLAVE_RECIBO_WHATSAPP = 'recibo_whatsapp';
/** Llamadas a Meta por recibo, contando la primera. Después queda el correo. */
export const INTENTOS_RECIBO_WHATSAPP = 3;
/** El tope que propone el panel al encender un país: cerca de un dólar al día en Venezuela. */
export const TOPE_RECIBO_WHATSAPP_SUGERIDO = 100;

export const esquemaAjustesReciboWhatsapp = z.object({
  /** País (dos letras) → interruptor y mensajes al día. Lo que no está, apagado. */
  paises: z.record(
    z.string().regex(/^[A-Z]{2}$/),
    z.object({ encendido: z.boolean(), topeDiario: z.number().int().min(0).max(5000) }),
  ),
});
export type AjustesReciboWhatsapp = z.infer<typeof esquemaAjustesReciboWhatsapp>;
export const AJUSTES_RECIBO_WHATSAPP_DE_FABRICA: AjustesReciboWhatsapp = { paises: {} };

export async function leerAjustesReciboWhatsapp(db: D1Database): Promise<AjustesReciboWhatsapp> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_RECIBO_WHATSAPP)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_RECIBO_WHATSAPP_DE_FABRICA;
  try {
    return esquemaAjustesReciboWhatsapp.parse(JSON.parse(f.valor));
  } catch (e) {
    console.error('recibo por WhatsApp: ajustes ilegibles, queda apagado', String(e));
    return AJUSTES_RECIBO_WHATSAPP_DE_FABRICA;
  }
}

export async function guardarAjustesReciboWhatsapp(db: D1Database, a: AjustesReciboWhatsapp) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_RECIBO_WHATSAPP, JSON.stringify(esquemaAjustesReciboWhatsapp.parse(a)))
    .run();
}

/** Un país conocido donde el recibo no sale ya siempre por correo. */
export function paisAdmiteReciboWhatsapp(pais: string | null | undefined): boolean {
  const p = datosPais(pais);
  return p !== null && p.reciboPorCorreoSiempre !== true;
}

/** Lo que cuenta para el tope: todo menos lo que Meta rechazó (eso no se cobra). */
const SQL_ENVIADOS_HOY = `SELECT COUNT(*) AS n FROM recibos_envios e
    JOIN operaciones o ON o.id = e.operacion_id JOIN zonas z ON z.id = o.zona_id
   WHERE e.canal = 'whatsapp' AND e.creado_en >= date('now') AND e.estado <> 'fallido'
     AND z.pais = `;

/** Recibos por WhatsApp de hoy en los viajes de un país (C-TOPES-DE-ENVIO-GLOBALES: en todas las bases). */
export const recibosWhatsappHoy = (env: Env | undefined, db: D1Database, pais: string) =>
  contarEnTodas(env, db, `${SQL_ENVIADOS_HOY}?`, pais);

export type CanalReciboWhatsapp = {
  para: string;
  nombre: string;
  idioma: 'es' | 'en';
  plantilla: PlantillaAviso;
  tope: number;
};

/**
 * ¿Se le puede ofrecer a esta persona el recibo de un viaje de ese país? Devuelve por dónde sale, o
 * null. Solo lee, y con el país apagado hace una sola lectura.
 */
export async function canalReciboWhatsapp(
  env: Env | undefined,
  db: D1Database,
  p: { usuarioId: string; pais: string | null | undefined },
): Promise<CanalReciboWhatsapp | null> {
  if (!env || !whatsappEncendido(env) || proveedorWhatsapp(env) !== 'meta') return null;
  const pais = p.pais ?? '';
  if (!paisAdmiteReciboWhatsapp(pais)) return null;
  const ajuste = new Map(Object.entries((await leerAjustesReciboWhatsapp(db)).paises)).get(pais);
  if (!ajuste?.encendido || ajuste.topeDiario < 1) return null;
  const u = await db
    .prepare(
      `SELECT u.nombre, u.idioma, u.telefono, u.telefono_verificado_en AS verificado,
              (SELECT c.telefono FROM codigos_telefono c WHERE c.usuario_id = u.id) AS confirmado,
              EXISTS (SELECT 1 FROM rezagados_bajas b WHERE b.usuario_id = u.id) AS baja
         FROM usuarios u WHERE u.id = ?`,
    )
    .bind(p.usuarioId)
    .first<{
      nombre: string;
      idioma: string | null;
      telefono: string | null;
      verificado: string | null;
      confirmado: string | null;
      baja: number;
    }>();
  const para = telefonoE164(u?.telefono, pais);
  // Sin confirmar, con otro número a medio confirmar o con la baja pedida: no se ofrece.
  if (!u?.verificado || !para || Number(u.baja)) return null;
  if (u.confirmado && telefonoE164(u.confirmado, pais) !== para) return null;
  if (!whatsappDestinoPermitido(env, para)) return null;
  const idioma = u.idioma === 'en' ? 'en' : 'es';
  const plantilla = plantillaAviso(AVISO.reciboViaje, idioma);
  const wf = await import('../whatsappFalta');
  if (!wf.plantillaUsable(await wf.estadoDePlantilla(db, plantilla))) return null;
  if ((await recibosWhatsappHoy(env, db, pais)) >= ajuste.topeDiario) return null;
  return { para, nombre: u.nombre, idioma, plantilla, tope: ajuste.topeDiario };
}

/** «•••2233»: la persona reconoce su celular sin que quede escrito entero en la pantalla. */
export const celularEnmascarado = (para: string) => `•••${para.slice(-4)}`;

export type EstadoEnvioWhatsapp = 'enviado' | 'enviando' | 'sin_respuesta' | 'fallido';

/** En qué quedó el recibo de un viaje por WhatsApp. Un «enviando» de más de dos minutos se cortó. */
export async function estadoReciboWhatsapp(
  db: D1Database,
  operacionId: string,
): Promise<EstadoEnvioWhatsapp | null> {
  const f = await db
    .prepare(
      `SELECT estado, creado_en < datetime('now', '-2 minutes') AS viejo
         FROM recibos_envios WHERE operacion_id = ? AND canal = 'whatsapp'`,
    )
    .bind(operacionId)
    .first<{ estado: EstadoEnvioWhatsapp; viejo: number }>();
  if (!f) return null;
  return f.estado === 'enviando' && Number(f.viejo) ? 'sin_respuesta' : f.estado;
}

/**
 * Aparta el envío ANTES de llamar a Meta: una fila por viaje, así dos toques mandan uno solo, y la
 * cuenta del día va en la misma instrucción, así dos viajes a la vez no pasan el tope. Un envío que
 * Meta rechazó se puede volver a pedir, hasta `INTENTOS_RECIBO_WHATSAPP` en total (también contados
 * aquí). false = ya estaba apartado, se acabaron los intentos o se llegó al tope.
 */
export async function apartarReciboWhatsapp(
  db: D1Database,
  operacionId: string,
  pais: string,
  tope: number,
): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT INTO recibos_envios (operacion_id, canal, estado, intentos)
       SELECT ?1, 'whatsapp', 'enviando', 1 WHERE (${SQL_ENVIADOS_HOY}?2) < ?3
       ON CONFLICT(operacion_id, canal) DO UPDATE SET estado = 'enviando', creado_en = datetime('now'),
              intentos = recibos_envios.intentos + 1, referencia = NULL
        WHERE recibos_envios.estado = 'fallido' AND recibos_envios.intentos < ?4`,
    )
    .bind(operacionId, pais, tope, INTENTOS_RECIBO_WHATSAPP)
    .run();
  return Boolean(r.meta?.changes);
}

/** ¿Ya se gastaron los intentos de este recibo? Entonces no se ofrece ni se llama a Meta. */
export async function sinIntentosReciboWhatsapp(
  db: D1Database,
  operacionId: string,
): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM recibos_envios
        WHERE operacion_id = ? AND canal = 'whatsapp' AND intentos >= ?`,
    )
    .bind(operacionId, INTENTOS_RECIBO_WHATSAPP)
    .first<{ si: number }>();
  return !!f;
}

export type ResultadoMeta = {
  estado: 'enviado' | 'fallido' | 'sin_respuesta';
  /** El identificador que dio Meta: por él se sabe después si llegó. */
  wamid: string | null;
};

/**
 * En qué quedó el intento, con su mensaje de Meta. Si Meta ya avisó que ese mensaje no llegó (el aviso
 * puede adelantarse a esta línea), queda «fallido».
 */
export const marcarReciboWhatsapp = (db: D1Database, operacionId: string, r: ResultadoMeta) =>
  db
    .prepare(
      `UPDATE recibos_envios SET referencia = ?2, estado = CASE WHEN EXISTS (
           SELECT 1 FROM rezagados_mensajes m WHERE m.canal = 'whatsapp_aviso' AND m.referencia = ?2
              AND m.estado = 'fallido') THEN 'fallido' ELSE ?1 END
        WHERE operacion_id = ?3 AND canal = 'whatsapp'`,
    )
    .bind(r.estado, r.wamid, operacionId)
    .run();

/**
 * Solo un «no» claro de Meta (4xx con su error) garantiza que el mensaje no salió. Un 5xx, un 408 o una
 * respuesta ilegible no lo garantizan.
 */
const esRechazoClaro = (status: number, error: unknown) =>
  status >= 400 && status < 500 && status !== 408 && !!error;

/**
 * Manda la plantilla con el PDF arriba. «fallido»: Meta contestó claro que no. «sin_respuesta»: no
 * contestó, o contestó algo que no lo aclara (5xx), y pudo haber salido: cuenta para el tope y no se repite. Nunca lanza. Cada intento queda en
 * `rezagados_mensajes`, donde Meta anota después si llegó y de donde salen el tablero y los gastos.
 */
export async function mandarReciboPorMeta(
  env: Env,
  db: D1Database,
  p: {
    canal: CanalReciboWhatsapp;
    usuarioId: string;
    operacionId: string;
    valores: string[];
    pdf: { enlace: string; nombre: string };
    /** El código secreto del recibo: el final del enlace del botón. */
    codigo: string;
  },
): Promise<ResultadoMeta> {
  const { baseMeta } = await import('../whatsappFalta');
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : 'v25.0';
  let estado: ResultadoMeta['estado'] = 'sin_respuesta';
  let wamid: string | null = null;
  let motivo = '';
  let omitido = false;
  try {
    await exigirAutorizado(env, 'numero', p.canal.para);
    const res = await fetch(
      `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(
          envioAvisoEnMeta(p.canal.plantilla, p.canal.para, p.valores, null, p.codigo, p.pdf),
        ),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const j = (await res.json().catch(() => null)) as {
      messages?: { id?: string }[];
      error?: { message?: string; code?: number };
    } | null;
    wamid = j?.messages?.[0]?.id ?? null;
    if (wamid) estado = 'enviado';
    else {
      if (esRechazoClaro(res.status, j?.error)) estado = 'fallido';
      motivo = `${j?.error?.code ?? res.status} ${j?.error?.message ?? 'sin id'}`;
    }
  } catch (e) {
    // C-PRUEBAS-SOLO-AUTORIZADOS: no salió seguro, así que no gasta el tope del día.
    omitido = esOmitido(e);
    if (omitido) estado = 'fallido';
    motivo = String(e instanceof Error ? e.message : e);
  }
  if (estado !== 'enviado' && !omitido)
    console.error('recibo por WhatsApp: no salió', p.operacionId, motivo);
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, referencia, detalle, texto)
       VALUES (?, ?, ?, 'whatsapp_aviso', ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      p.usuarioId,
      AVISO.reciboViaje,
      // Con el intento: un rechazo que se vuelve a pedir deja las dos filas.
      `recibo:${p.operacionId}:${id.slice(0, 8)}`,
      estado === 'enviado' ? 'enviado' : omitido ? 'sin_destino' : 'fallido',
      wamid,
      JSON.stringify({
        operacion: p.operacionId,
        ...(motivo ? { motivo: motivo.slice(0, 200) } : {}),
      }),
      textoAviso(p.canal.plantilla, p.valores).slice(0, 1000),
    )
    .run()
    // El mensaje ya salió (o no): la bitácora nunca cambia lo que se le dice al pasajero.
    .catch((e: unknown) => console.error('recibo por WhatsApp: sin anotar', p.operacionId, e));
  return { estado, wamid };
}

/**
 * Meta avisó después que un mensaje no se entregó (por ejemplo, el número no tiene WhatsApp). Si era un
 * recibo, deja de contar como enviado: no gasta el tope y el pasajero puede volver a pedirlo. Solo vale
 * para el mensaje del intento vigente: Meta repite sus avisos, y el de un intento viejo no puede tocar
 * uno posterior, esté en camino, entregado o fallido.
 */
export async function reciboWhatsappNoEntregado(db: D1Database, referencia: string) {
  await db
    .prepare(
      `UPDATE recibos_envios SET estado = 'fallido'
        WHERE canal = 'whatsapp' AND referencia = ?1 AND estado = 'enviado' AND operacion_id =
         (SELECT json_extract(m.detalle, '$.operacion') FROM rezagados_mensajes m
           WHERE m.canal = 'whatsapp_aviso' AND m.referencia = ?1 AND m.paso = '${AVISO.reciboViaje}'
             AND m.estado = 'fallido')`,
    )
    .bind(referencia)
    .run();
}
