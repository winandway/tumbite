import { correoCanonico, type Idioma } from '@tumbite/compartido';
import { exigirAutorizado } from './destinosDePruebas';
import type { Env } from './env';
import { nuevoId, sha256 } from './cripto';
import { DOMINIO_CORREO, dominioCorreo, enviarCorreo } from './correo';
import { telefonoE164 } from './sms';
import { enviarTextoWhatsapp, whatsappConfigurado } from './whatsapp';
import { AVISO, envioAvisoEnMeta, plantillaAviso } from './whatsappPlantillasAvisos';
import { textoParaPlantilla } from './camila/respuestaEquipo';

/**
 * C-CANDIDATO-ESCRIBIRLE (16 dic 2026, pedido de Richard por Gerencia) — todos los países · servidor.
 *
 * «Escribirle» en la ficha del candidato a Gerente de Zona: el primer contacto es una conversación
 * DENTRO de la ficha, desde Divoox. Nunca sale el número personal de nadie del equipo:
 * - WhatsApp: por el número oficial de Divoox (el de los avisos y de Camila). Dentro de las 24 horas
 *   desde la última respuesta del candidato sale como mensaje de sesión; fuera de esa ventana, con la
 *   plantilla de utilidad `divoox_candidato_gerente`, que lleva el mensaje del equipo.
 * - Correo: desde el correo de Divoox, con una dirección de respuesta propia de esa ficha
 *   («support+g…@divoox.com»).
 * La respuesta del candidato (por WhatsApp o por correo) vuelve al hilo de la ficha con su fecha, NO a
 * Camila, y la campana del superadmin avisa. Cada mensaje queda en el historial con quién lo mandó y
 * cuándo. Nunca en silencio: si un mensaje no salió, queda en el hilo con el motivo.
 */

/** Cuánto tiempo después del último mensaje del equipo se reconoce una respuesta por WhatsApp. */
export const DIAS_CONVERSACION = 30;
/** Cuántas respuestas de un mismo candidato entran por día (un contestador no llena la ficha). */
export const ENTRADAS_POR_DIA = 40;
export const MAXIMO_MENSAJE = 2000;

export type CanalCandidato = 'whatsapp' | 'correo';

export type MensajeCandidato = {
  id: string;
  canal: CanalCandidato;
  direccion: 'salida' | 'entrada';
  texto: string;
  autorNombre: string;
  resultado: 'enviado' | 'plantilla' | 'fallo' | 'recibido';
  motivo: string;
  creadoEn: string;
};

type Ficha = {
  id: string;
  nombre: string;
  celular: string;
  correo: string;
  zona: string;
  pais: string;
  idioma: string;
};

const COLUMNAS_MENSAJE = `id, canal, direccion, texto, autor_nombre AS autorNombre, resultado, motivo,
  creado_en AS creadoEn`;

/** La clave de la dirección de respuesta de una ficha (no se puede adivinar sin el secreto). */
export async function claveHiloCandidato(env: Pick<Env, 'GERENTE_SECRETO'>, id: string) {
  return (await sha256(`candidato-hilo:${id}:${env.GERENTE_SECRETO ?? ''}`)).slice(0, 20);
}

/** «support+g…@divoox.com» en producción; en los sitios de prueba no hay entrada de correo propia. */
export async function direccionCandidato(
  env: Pick<Env, 'GERENTE_SECRETO' | 'SITIO_URL'>,
  id: string,
) {
  // Sin el secreto la clave se podría calcular con el id: entonces no se ofrece responder por correo.
  if (dominioCorreo(env) !== DOMINIO_CORREO || !env.GERENTE_SECRETO) return null;
  return `support+g${await claveHiloCandidato(env, id)}@${DOMINIO_CORREO}`;
}

export async function mensajesDe(db: D1Database, postulacionId: string) {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS_MENSAJE} FROM postulaciones_gerente_mensajes WHERE postulacion_id = ?
        ORDER BY creado_en, rowid LIMIT 300`,
    )
    .bind(postulacionId)
    .all<MensajeCandidato>();
  return results;
}

/** ¿Respondió por WhatsApp en las últimas 24 horas? Entonces sale texto libre (regla de Meta). */
async function ventanaAbierta(db: D1Database, postulacionId: string) {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM postulaciones_gerente_mensajes
        WHERE postulacion_id = ? AND canal = 'whatsapp' AND direccion = 'entrada'
          AND creado_en > datetime('now', '-24 hours') LIMIT 1`,
    )
    .bind(postulacionId)
    .first<{ si: number }>();
  return Boolean(f?.si);
}

/** Lo que el panel necesita para pintar los botones: por dónde se le puede escribir. */
export async function canalesDe(
  env: Env,
  db: D1Database,
  f: { id: string; celular: string; correo: string },
) {
  return {
    whatsapp: Boolean(telefonoE164(f.celular)),
    whatsappOficial: whatsappConfigurado(env),
    ventanaAbierta: await ventanaAbierta(db, f.id),
    correo: Boolean(f.correo.trim()),
  };
}

const firma = (idioma: Idioma) => (idioma === 'en' ? 'Divoox Management' : 'Gerencia de Divoox');
const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? '';

type Salida = {
  resultado: 'enviado' | 'plantilla' | 'fallo';
  motivo: string;
  referencia: string | null;
};

async function porWhatsapp(
  env: Env,
  db: D1Database,
  f: Ficha,
  para: string,
  texto: string,
): Promise<Salida> {
  const idioma: Idioma = f.idioma === 'en' ? 'en' : 'es';
  if (!whatsappConfigurado(env))
    return { resultado: 'fallo', motivo: 'sin_whatsapp', referencia: null };
  if (await ventanaAbierta(db, f.id)) {
    const r = await enviarTextoWhatsapp(env, para, `${texto}\n\n${firma(idioma)}`);
    return r.ok
      ? { resultado: 'enviado', motivo: '', referencia: r.referencia ?? null }
      : { resultado: 'fallo', motivo: r.motivo ?? 'sin_motivo', referencia: null };
  }
  // Fuera de la ventana: solo con la plantilla aprobada por Meta como de utilidad.
  const def = plantillaAviso(AVISO.candidatoGerente, idioma);
  const wf = await import('./whatsappFalta');
  if (!wf.plantillaUsable(await wf.estadoDePlantilla(db, def)))
    return { resultado: 'fallo', motivo: 'plantilla_no_aprobada', referencia: null };
  const valores = [
    primerNombre(f.nombre) || '👋',
    f.zona.trim() || f.pais,
    textoParaPlantilla(texto),
  ];
  try {
    await exigirAutorizado(env, 'numero', para);
    const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
      ? env.META_WHATSAPP_VERSION!
      : 'v25.0';
    const res = await fetch(
      `${wf.baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID ?? '')}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(envioAvisoEnMeta(def, para, valores)),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const j = (await res.json().catch(() => null)) as {
      messages?: { id?: string }[];
      error?: { message?: string; code?: number };
    } | null;
    const wamid = j?.messages?.[0]?.id ?? null;
    if (!wamid)
      return {
        resultado: 'fallo',
        motivo: `meta ${j?.error?.code ?? res.status} ${j?.error?.message ?? ''}`
          .trim()
          .slice(0, 200),
        referencia: null,
      };
    return { resultado: 'plantilla', motivo: '', referencia: wamid };
  } catch (e) {
    return { resultado: 'fallo', motivo: String(e).slice(0, 200), referencia: null };
  }
}

async function porCorreo(
  env: Env,
  f: Ficha,
  texto: string,
  autorId: string,
): Promise<{ resultado: 'enviado' | 'fallo'; motivo: string; hilo: string }> {
  const idioma: Idioma = f.idioma === 'en' ? 'en' : 'es';
  const [responderA, hilo] = await Promise.all([
    direccionCandidato(env, f.id),
    claveHiloCandidato(env, f.id),
  ]);
  const zona = f.zona.trim();
  const r = await enviarCorreo(env, {
    de: 'hola',
    para: f.correo.trim(),
    idioma,
    ...(responderA ? { responderA } : {}),
    asunto:
      idioma === 'en'
        ? `Your Zone Manager application for ${zona}`
        : `Tu postulación como Gerente de Zona de ${zona}`,
    texto: [
      texto.trim(),
      '',
      firma(idioma),
      '',
      idioma === 'en'
        ? 'You can reply to this email and we will answer you right here.'
        : 'Puedes responder a este correo y te contestamos aquí mismo.',
    ].join('\n'),
    // Ya queda en el hilo de la ficha; no se repite en el historial general.
    historial: false,
    autor: 'soporte',
    autorId,
    prioridad: 'indispensable',
    tipo: 'candidato gerente',
  }).catch((e: unknown) => ({ ok: false as const, motivo: String(e) }));
  if (r.ok) return { resultado: 'enviado', motivo: '', hilo };
  return { resultado: 'fallo', motivo: String(r.motivo ?? 'sin_motivo').slice(0, 200), hilo };
}

/**
 * El equipo le escribe al candidato desde su ficha. Siempre queda en el hilo, salga o no; `resultado`
 * dice si salió (por WhatsApp con texto libre o con su plantilla, o por correo) o por qué no.
 */
export async function escribirCandidato(
  env: Env,
  db: D1Database,
  postulacionId: string,
  canal: CanalCandidato,
  texto: string,
  autor: { id: string; nombre: string },
): Promise<MensajeCandidato | null> {
  const f = await db
    .prepare(
      'SELECT id, nombre, celular, correo, zona, pais, idioma FROM postulaciones_gerente WHERE id = ?',
    )
    .bind(postulacionId)
    .first<Ficha>();
  if (!f) return null;
  const limpio = texto.trim().slice(0, MAXIMO_MENSAJE);
  let salida: Salida;
  let para = '';
  let hilo = '';
  if (canal === 'whatsapp') {
    para = telefonoE164(f.celular) ?? '';
    salida = para
      ? await porWhatsapp(env, db, f, para, limpio)
      : { resultado: 'fallo', motivo: 'sin_celular', referencia: null };
  } else if (!f.correo.trim()) {
    salida = { resultado: 'fallo', motivo: 'sin_correo', referencia: null };
  } else {
    para = correoCanonico(f.correo.trim());
    const r = await porCorreo(env, f, limpio, autor.id);
    hilo = r.hilo;
    salida = { resultado: r.resultado, motivo: r.motivo, referencia: null };
  }
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO postulaciones_gerente_mensajes
         (id, postulacion_id, canal, direccion, texto, para, hilo, autor_id, autor_nombre, resultado, motivo, referencia)
       VALUES (?, ?, ?, 'salida', ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      f.id,
      canal,
      limpio,
      para,
      hilo,
      autor.id,
      autor.nombre.slice(0, 120),
      salida.resultado,
      salida.motivo,
      salida.referencia,
    )
    .run();
  return db
    .prepare(`SELECT ${COLUMNAS_MENSAJE} FROM postulaciones_gerente_mensajes WHERE id = ?`)
    .bind(id)
    .first<MensajeCandidato>();
}

/** ¿Este candidato ya pasó su tope de respuestas del día? */
async function pasoElTope(db: D1Database, postulacionId: string) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM postulaciones_gerente_mensajes
        WHERE postulacion_id = ? AND direccion = 'entrada' AND creado_en >= datetime('now', '-1 day')`,
    )
    .bind(postulacionId)
    .first<{ n: number }>();
  return Number(f?.n ?? 0) >= ENTRADAS_POR_DIA;
}

async function guardarEntrada(
  db: D1Database,
  postulacionId: string,
  canal: CanalCandidato,
  texto: string,
  para: string,
  referencia: string,
  nombre: string,
) {
  // La referencia (id de Meta o del correo) es única: un reintento no entra dos veces.
  await db
    .prepare(
      `INSERT OR IGNORE INTO postulaciones_gerente_mensajes
         (id, postulacion_id, canal, direccion, texto, para, autor_nombre, resultado, referencia)
       VALUES (?, ?, ?, 'entrada', ?, ?, ?, 'recibido', ?)`,
    )
    .bind(
      nuevoId(),
      postulacionId,
      canal,
      texto.slice(0, 4000),
      para,
      nombre.slice(0, 120),
      referencia,
    )
    .run();
}

/**
 * Una respuesta por WhatsApp. Si ese número tiene una conversación de candidato reciente (el equipo
 * le escribió en los últimos 30 días), entra al hilo de su ficha y NO a Camila. Devuelve si la tomó.
 */
export async function recibirWhatsappCandidato(
  db: D1Database,
  para: string,
  texto: string,
  wamid: string,
): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT m.postulacion_id AS id, p.nombre FROM postulaciones_gerente_mensajes m
         JOIN postulaciones_gerente p ON p.id = m.postulacion_id
        WHERE m.canal = 'whatsapp' AND m.para = ? AND m.direccion = 'salida'
          AND m.resultado IN ('enviado', 'plantilla')
          AND m.creado_en > datetime('now', '-${DIAS_CONVERSACION} days')
        ORDER BY m.creado_en DESC LIMIT 1`,
    )
    .bind(para)
    .first<{ id: string; nombre: string }>();
  if (!f) return false;
  // Pasado el tope se toma igual (no va a Camila) pero no se guarda: un contestador no llena la ficha.
  if (await pasoElTope(db, f.id)) return true;
  await guardarEntrada(db, f.id, 'whatsapp', texto, para, wamid, f.nombre);
  return true;
}

/**
 * Una respuesta por correo a la dirección de una ficha («support+g…»). Entra al hilo de esa ficha. Si
 * la clave no es de ninguna ficha, no la toma (sigue su camino a Camila).
 */
export async function recibirCorreoCandidato(
  env: Pick<Env, 'GERENTE_SECRETO'>,
  db: D1Database,
  d: { de: string; nombre: string; para?: string; texto: string; messageId: string },
): Promise<boolean> {
  if (!env.GERENTE_SECRETO) return false;
  const marca = /\+g([0-9a-f]{20})@/i.exec(d.para ?? '');
  if (!marca?.[1]) return false;
  const clave = marca[1].toLowerCase();
  const f = await db
    .prepare(
      `SELECT m.postulacion_id AS id, p.nombre, p.correo FROM postulaciones_gerente_mensajes m
         JOIN postulaciones_gerente p ON p.id = m.postulacion_id
        WHERE m.hilo = ? LIMIT 1`,
    )
    .bind(clave)
    .first<{ id: string; nombre: string; correo: string }>();
  if (!f || (await claveHiloCandidato(env, f.id)) !== clave) return false;
  if (await pasoElTope(db, f.id)) return true;
  const deOtra = correoCanonico(d.de) !== correoCanonico(f.correo);
  const texto = deOtra
    ? `${d.texto}\n\n(Escribió desde otra dirección: ${d.de.trim().slice(0, 160)})`
    : d.texto;
  await guardarEntrada(
    db,
    f.id,
    'correo',
    texto,
    correoCanonico(d.de),
    d.messageId,
    d.nombre || f.nombre,
  );
  return true;
}
