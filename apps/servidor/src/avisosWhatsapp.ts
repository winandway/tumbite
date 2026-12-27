import { contarEnTodas } from './topesGlobales';
import { esOmitido, exigirAutorizado } from './destinosDePruebas';
import { z } from 'zod';
import type { Env } from './env';
import { anotarEntregaAlertas } from './panicoAlertasZona';
import { nuevoId } from './cripto';
import { reciboWhatsappNoEntregado } from './recibo/reciboWhatsapp';
import {
  type NombreAviso,
  type Servicio,
  plantillaParaMandar,
  envioAvisoEnMeta,
  plantillaAviso,
  textoAviso,
} from './whatsappPlantillasAvisos';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026, encargo 0.6 de Richard: «avisarle al cliente antes de que
 * pregunte») — todos los países, con interruptor por servicio y por ciudad.
 *
 * La pieza ÚNICA que manda un aviso de pedido por WhatsApp (viaje, envío, comida, logística, saldo,
 * conductores). Cada aviso:
 * - sale solo si su plantilla está APROBADA en Meta como UTILIDAD (si no, no sale y no falla);
 * - solo a quien confirmó su celular POR WhatsApp y no pidió la baja (`consentimientos`, la misma
 *   regla que «te falta»), nunca a cuentas internas ni de revisión;
 * - UNA sola vez por evento y por persona: la fila se aparta con un índice único ANTES de llamar a
 *   Meta (un reintento de la transición no manda dos);
 * - dentro del tope diario de mensajes y de dólares, configurable;
 * - con su interruptor: servicio encendido y la ciudad no apagada para ese servicio.
 * Queda en `rezagados_mensajes` con el canal `whatsapp_aviso` (su línea de tiempo: enviado,
 * entregado, leído, fallido), que es lo que cuenta el tablero. Nunca frena el pedido: todo error
 * queda anotado y el pedido sigue. Mirar no escribe.
 */

export const CANAL_AVISO = 'whatsapp_aviso';
export const CLAVE_AJUSTES_AVISOS = 'whatsapp_avisos';
/** Lo que cuesta un mensaje de utilidad (Meta, noviembre de 2026: Venezuela ~0,01; EE. UU. 0,0034). */
export const COSTO_AVISO_USD = 0.01;
/** Cuántos días se puede ver la foto de un aviso por su enlace (Meta la baja al mandarla). */
export const DIAS_FOTO_AVISO = 7;

export const SERVICIOS_AVISO: readonly Servicio[] = [
  'viaje',
  'envio',
  'comida',
  'logistica',
  'saldo',
  'conductor',
];

export const esquemaAjustesAvisos = z.object({
  /** Servicio → encendido. */
  servicios: z.object({
    viaje: z.boolean(),
    envio: z.boolean(),
    comida: z.boolean(),
    logistica: z.boolean(),
    saldo: z.boolean(),
    conductor: z.boolean(),
  }),
  /** Ciudad → los servicios APAGADOS en esa ciudad (lo que no está, sigue al servicio). */
  apagadosPorZona: z.record(
    z.string().min(1).max(64),
    z.array(z.enum(['viaje', 'envio', 'comida', 'logistica', 'saldo', 'conductor'])).max(6),
  ),
  topeDiario: z.number().int().min(0).max(20_000),
  presupuestoDiaUsd: z.number().min(0).max(500),
  costoUsd: z.number().min(0).max(1),
});
export type AjustesAvisos = z.infer<typeof esquemaAjustesAvisos>;

/**
 * De fábrica todo encendido: los avisos empiezan a salir solos el día que Meta aprueba cada
 * plantilla (sin aprobación no sale nada). El equipo apaga un servicio o una ciudad desde el panel.
 */
export const AJUSTES_AVISOS_DE_FABRICA: AjustesAvisos = {
  servicios: {
    viaje: true,
    envio: true,
    comida: true,
    logistica: true,
    saldo: true,
    conductor: true,
  },
  apagadosPorZona: {},
  topeDiario: 1500,
  presupuestoDiaUsd: 15,
  costoUsd: COSTO_AVISO_USD,
};

export async function leerAjustesAvisos(db: D1Database): Promise<AjustesAvisos> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_AVISOS)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_AVISOS_DE_FABRICA;
  try {
    const r = esquemaAjustesAvisos.safeParse(JSON.parse(f.valor));
    if (r.success) return r.data;
  } catch {
    // Ilegible: van los de fábrica (y el panel lo vuelve a guardar bien).
  }
  console.error('avisos whatsapp: ajustes ilegibles, van los de fábrica');
  return AJUSTES_AVISOS_DE_FABRICA;
}

export async function guardarAjustesAvisos(db: D1Database, a: AjustesAvisos) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_AJUSTES_AVISOS, JSON.stringify(esquemaAjustesAvisos.parse(a)))
    .run();
}

/** El servicio está encendido en esa ciudad. */
export function encendidoEn(a: AjustesAvisos, servicio: Servicio, zonaId: string | null) {
  // C-CODIGO-LLEGA: «confirma tu celular» no es un aviso de pedido; tiene su propio interruptor.
  if (servicio === 'cuenta') return false;
  // C-RESPUESTA-FUERA-DE-VENTANA: la persona nos preguntó; su respuesta no se apaga por servicio ni ciudad.
  if (servicio === 'soporte') return true;
  // C-PANICO-ALERTAS-ZONA: la alerta de pánico sale por su propio camino (consentimiento de la persona).
  if (servicio === 'seguridad') return true;
  if (!new Map(Object.entries(a.servicios)).get(servicio)) return false;
  return !(
    zonaId && (new Map(Object.entries(a.apagadosPorZona)).get(zonaId) ?? []).includes(servicio)
  );
}

export type Resultado =
  | 'enviado'
  | 'sin_meta'
  | 'apagado'
  | 'plantilla_no_aprobada'
  | 'sin_permiso'
  | 'repetido'
  | 'tope'
  | 'omitido'
  | 'fallido';

export type PedidoAviso = {
  usuarioId: string;
  aviso: NombreAviso;
  /** El evento que lo dispara (p. ej. `pedido:<id>`): con la persona y el aviso, una sola vez. */
  evento: string;
  zonaId: string | null;
  /** Los valores de las variables, en el idioma de la persona. */
  valores: (idioma: 'es' | 'en') => string[];
  /** La foto de arriba (clave del almacén), para las plantillas con foto. */
  imagenClave?: string | null;
  destinoAutorizado?: string;
};

const TIEMPO_MS = 10_000;

/**
 * Manda UN aviso por WhatsApp si se puede, o dice por qué no. Nunca lanza.
 * `sitio`: la dirección pública (para el enlace de la foto).
 */
export async function avisarPorWhatsapp(
  env: Env | undefined,
  db: D1Database,
  p: PedidoAviso,
  sitio?: string,
): Promise<Resultado> {
  try {
    if (
      !env?.META_WHATSAPP_TOKEN ||
      !env.META_WHATSAPP_PHONE_ID ||
      env.WHATSAPP_PROVEEDOR === 'twilio'
    )
      return 'sin_meta';
    const ajustes = await leerAjustesAvisos(db);
    const def0 = plantillaAviso(p.aviso, 'es');
    if (!encendidoEn(ajustes, def0.servicio, p.zonaId)) return 'apagado';
    const persona = await db
      .prepare('SELECT idioma FROM usuarios WHERE id = ?')
      .bind(p.usuarioId)
      .first<{ idioma: string | null }>();
    if (!persona) return 'sin_permiso';
    const idioma: 'es' | 'en' = persona.idioma === 'en' ? 'en' : 'es';
    const wf = await import('./whatsappFalta');
    // C-PLANTILLA-UTILITY: la variante transaccional si Meta ya la aprobó como UTILITY; si no, la vieja.
    const def = await plantillaParaMandar(
      p.aviso,
      idioma,
      (d) => wf.estadoDePlantilla(db, d),
      wf.plantillaUsable,
    );
    if (!def) return 'plantilla_no_aprobada';
    const permiso = (await wf.consentimientos(db, [p.usuarioId])).get(p.usuarioId);
    if (
      !permiso?.ok ||
      !permiso.para ||
      (p.destinoAutorizado && permiso.para !== p.destinoAutorizado)
    )
      return 'sin_permiso';
    // C-TOPES-DE-ENVIO-GLOBALES: el tope y el presupuesto del día son uno para todos los estados.
    const n = await contarEnTodas(
      env,
      db,
      `SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE canal = ? AND creado_en >= date('now')
         AND estado <> 'sin_destino'`,
      CANAL_AVISO,
    );
    if (n >= ajustes.topeDiario || (n + 1) * ajustes.costoUsd > ajustes.presupuestoDiaUsd)
      return 'tope';
    const valores = p.valores(idioma);
    const id = nuevoId();
    // Apartar ANTES de llamar a Meta: el índice único (persona, aviso, evento) no deja mandar dos.
    const apartado = await db
      .prepare(
        `INSERT OR IGNORE INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, detalle, texto)
         VALUES (?, ?, ?, ?, ?, 'enviando', ?, ?)`,
      )
      .bind(
        id,
        p.usuarioId,
        p.aviso,
        CANAL_AVISO,
        p.evento.slice(0, 120),
        JSON.stringify(p.imagenClave ? { imagen: p.imagenClave } : {}),
        textoAviso(def, valores).slice(0, 1000),
      )
      .run();
    if (!apartado.meta.changes) return 'repetido';
    const raiz = (sitio ?? env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
    const imagen = def.imagen && p.imagenClave ? `${raiz}/datos/publico/whatsapp/foto/${id}` : null;
    let wamid: string | null = null;
    let motivo = '';
    let omitido = false;
    try {
      await exigirAutorizado(env, 'numero', permiso.para);
      const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
        ? env.META_WHATSAPP_VERSION!
        : 'v25.0';
      const res = await fetch(
        `${wf.baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID)}/messages`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(envioAvisoEnMeta(def, permiso.para, valores, imagen)),
          signal: AbortSignal.timeout(TIEMPO_MS),
        },
      );
      const j = (await res.json().catch(() => null)) as {
        messages?: { id?: string }[];
        error?: { message?: string; code?: number };
      } | null;
      wamid = j?.messages?.[0]?.id ?? null;
      if (!wamid) motivo = `${j?.error?.code ?? res.status} ${j?.error?.message ?? 'sin id'}`;
    } catch (e) {
      omitido = esOmitido(e);
      motivo = String(e instanceof Error ? e.message : e);
    }
    await db
      .prepare('UPDATE rezagados_mensajes SET estado = ?, referencia = ?, detalle = ? WHERE id = ?')
      .bind(
        // «sin_destino» queda fuera del tope del día (C-PRUEBAS-SOLO-AUTORIZADOS).
        wamid ? 'enviado' : omitido ? 'sin_destino' : 'fallido',
        wamid,
        JSON.stringify({
          ...(p.imagenClave ? { imagen: p.imagenClave } : {}),
          ...(motivo ? { motivo: motivo.slice(0, 200) } : {}),
        }),
        id,
      )
      .run();
    return wamid ? 'enviado' : omitido ? 'omitido' : 'fallido';
  } catch (e) {
    console.error('avisos whatsapp: no salió', p.aviso, p.evento, String(e));
    return 'fallido';
  }
}

/** Estados de entrega de Meta (enviado → entregado → leído; o fallido) para los avisos. */
export async function anotarEstadosAvisos(
  db: D1Database,
  estados: readonly { id?: string; status?: string }[],
) {
  for (const s of estados) {
    const estado =
      s.status === 'delivered'
        ? 'entregado'
        : s.status === 'read'
          ? 'leido'
          : s.status === 'failed'
            ? 'fallido'
            : null;
    if (!s.id || !estado) continue;
    // Nunca hacia atrás: leído no vuelve a entregado; fallido es final.
    await db
      .prepare(
        `UPDATE rezagados_mensajes SET estado = ?1 WHERE canal = '${CANAL_AVISO}' AND referencia = ?2
           AND estado NOT IN (?1, 'fallido') AND NOT (estado = 'leido' AND ?1 = 'entregado')
           -- C-ENTREGA-NO-RETROCEDE: un «failed» tardío no pisa lo ya entregado o leído.
           AND NOT (?1 = 'fallido' AND estado IN ('entregado', 'leido'))`,
      )
      .bind(estado, s.id)
      .run();
    // C-PANICO-ALERTAS-ZONA: el WhatsApp de la alerta de pánico también sube (entregado, leído).
    await anotarEntregaAlertas(db, s.id, estado);
    // C-RECIBO-VIAJE: un recibo que no llegó se puede volver a pedir.
    if (estado === 'fallido') await reciboWhatsappNoEntregado(db, s.id);
  }
}

/** La foto de un aviso (la pide Meta por su enlace al mandar). Solo existe unos días. */
export async function fotoDeAviso(env: Env, db: D1Database, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id) || !env.BUCKET) return null;
  const f = await db
    .prepare(
      `SELECT detalle FROM rezagados_mensajes WHERE id = ? AND canal = '${CANAL_AVISO}'
         AND creado_en > datetime('now', '-${DIAS_FOTO_AVISO} days')`,
    )
    .bind(id)
    .first<{ detalle: string }>();
  if (!f) return null;
  let clave: unknown;
  try {
    clave = (JSON.parse(f.detalle) as { imagen?: unknown }).imagen;
  } catch {
    return null;
  }
  if (typeof clave !== 'string' || !clave) return null;
  return env.BUCKET.get(clave);
}

/** El tablero: avisos de hoy y de los últimos 7 días, por aviso y por estado. Solo lee. */
export async function tableroAvisos(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT paso AS aviso, estado, COUNT(*) AS n,
         SUM(creado_en >= date('now')) AS hoy
         FROM rezagados_mensajes WHERE canal = ? AND creado_en > datetime('now', '-7 days')
        GROUP BY paso, estado`,
    )
    .bind(CANAL_AVISO)
    .all<{ aviso: string; estado: string; n: number; hoy: number }>();
  const porAviso = new Map<string, Record<string, number>>();
  const total = { enviados: 0, entregados: 0, leidos: 0, fallidos: 0, hoy: 0 };
  for (const r of results) {
    const fila = porAviso.get(r.aviso) ?? {};
    fila[r.estado] = Number(r.n);
    porAviso.set(r.aviso, fila);
    const n = Number(r.n);
    if (r.estado !== 'enviando') total.enviados += n;
    if (r.estado === 'entregado') total.entregados += n;
    if (r.estado === 'leido') {
      total.leidos += n;
      total.entregados += n;
    }
    if (r.estado === 'fallido') total.fallidos += n;
    total.hoy += Number(r.hoy ?? 0);
  }
  return { total, porAviso: Object.fromEntries(porAviso) };
}

/** El primer nombre (los avisos saludan por el nombre de pila). */
export const primerNombre = (n: string | null | undefined) =>
  (n ?? '').trim().split(/\s+/)[0] ?? '';
