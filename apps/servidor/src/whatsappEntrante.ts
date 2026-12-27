import { marcaPermiso, permisoDriver } from './camila/pilotoDriver';
import { nuevoId } from './cripto';
/* eslint-disable security/detect-object-injection -- claves de idioma (es/en) y tipos de Meta contra listas propias */
import type { Env } from './env';
import { guardarError } from './errores';
import { whatsappConfigurado } from './whatsapp';
import { telefonoE164 } from './sms';
import { enviarPorCanal } from './camila/canales';
import { respuestaEnlacesRichard } from './camila/enlacesRichard';
import { turnoDeFoto } from './camila/formulario';
import { formatoDeChat } from './camila/formatoChat';
import { bajarMediaWhatsapp } from './whatsappMedia';
import { recibirMensaje } from './camila/cerebro';
import { apuntarAudio, atenderAudio } from './camila/percepcion/enCurso';
import { pideSinIa } from './camila/atencionPersonas';
import { atenderPedidoSinIa, pedidoPasadoElTope } from './camila/pedidoSinIa';
import { esRespuestaAutomatica, soloEmojis } from './camila/frecuentes';
import { cerrarSiEraContestador } from './camila/retomarCasos';
import { SIN_RESPUESTA, esperarRafaga, llegoOtro } from './camila/rafaga';
import { recibirWhatsappCandidato } from './candidatoMensajes';
import { type Persona, personaDeTelefono, sentenciaMensaje } from './camila/memoria';
import {
  RESPUESTAS_VERIFICAR,
  codigoDelMensaje,
  idiomaDelMensaje,
  verificarDesdeWhatsapp,
} from './verificarWhatsapp';

/**
 * C-WHATSAPP-ENTRANTE (25 nov 2026, encargo de Richard por el coordinador) — todos los países.
 *
 * La plantilla «te falta» dice «responde a este mensaje»: las respuestas ahora llegan. El aviso de
 * Meta (el mismo webhook, con su firma ya comprobada en la ruta) trae los mensajes ENTRANTES; cada
 * uno entra a la bandeja de soporte de siempre (el hilo de Camila de esa persona, canal «WhatsApp»):
 * - La cuenta se busca por el celular canónico (personaDeTelefono). Un número desconocido deja una
 *   ficha SIN cuenta y se atiende como visitante (sin datos de cuenta).
 * - Camila responde con sus reglas de siempre (cerebro.ts) y con el modelo, sin pedir permiso
 *   (C-CAMILA-IA-SIN-PREGUNTAR: también a quien dijo que no en una app o en la web), dentro de su tope
 *   de gasto. Su respuesta sale por WhatsApp como mensaje de sesión, solo dentro de la ventana de
 *   24 horas (camila/canales.ts). El equipo responde desde el panel, con la misma ventana.
 * - Audio: se baja y se transcribe (C-CAMILA-ESCUCHA, camila/percepcion/escucha.ts); lo que dijo es su
 *   mensaje. Foto, video o documento: se anota «mandó una foto», etc.; el equipo autorizado puede abrirlo.
 * - «BAJA», «STOP», «no más»: baja de los avisos de registro (rezagados_bajas, la misma baja del
 *   correo; el WhatsApp «te falta» la respeta). Se le confirma por el mismo canal, sin IA.
 * - Idempotente por el id del mensaje de Meta (whatsapp_entrantes): un reintento no duplica nada.
 *   Si algo falla a medias queda «fallido» y el reintento de Meta lo vuelve a intentar, como mucho
 *   MAX_INTENTOS_ENTRANTE veces; después queda en errores_servidor.
 * - Tope por número: ENTRANTES_POR_NUMERO_DIA intentos al día (los fallidos cuentan); lo de más se
 *   marca y no se procesa (un robot no convierte esto en una factura de IA).
 * - La huella del número es un HMAC con WHATSAPP_HUELLA_SECRETO; sin él no se guarda huella, rige un
 *   tope general y el canario lo dice. La tabla se limpia sola a los 7 días (limpiarEntrantes).
 * Nunca se guarda el número en claro fuera de la ficha de Camila.
 */
export const ENTRANTES_POR_NUMERO_DIA = 30;

/** Palabras de baja (el mensaje entero, sin importar mayúsculas, acentos ni signos). */
const BAJA =
  /^(baja|darme de baja|stop|parar|para|no mas|no quiero mas|cancelar|unsubscribe|unsuscribe)$/;
export const esBaja = (texto: string) =>
  BAJA.test(
    texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );

const CONFIRMA_BAJA = {
  es: 'Listo, no te enviaremos más avisos de tu registro por WhatsApp. Si necesitas ayuda, escríbenos aquí.',
  en: 'Done, we will not send you more sign-up notices on WhatsApp. If you need help, write to us here.',
};

const MEDIO: Record<string, { es: string; en: string }> = {
  image: { es: '(mandó una foto)', en: '(sent a photo)' },
  audio: { es: '(mandó un audio)', en: '(sent an audio message)' },
  voice: { es: '(mandó un audio)', en: '(sent an audio message)' },
  video: { es: '(mandó un video)', en: '(sent a video)' },
  document: { es: '(mandó un documento)', en: '(sent a document)' },
  sticker: { es: '(mandó un sticker)', en: '(sent a sticker)' },
  location: { es: '(mandó una ubicación)', en: '(sent a location)' },
};
const OTRO = {
  es: '(mandó algo que no se puede leer aquí)',
  en: '(sent something we cannot read here)',
};

type MensajeMeta = {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  audio?: { id?: string };
  video?: { id?: string; caption?: string };
  reaction?: { emoji?: string };
  location?: { latitude?: number; longitude?: number };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  // C-CAMILA-DOCUMENTOS: el id del archivo (solo se baja si Camila pidió esa foto).
  image?: { id?: string; mime_type?: string; caption?: string };
  document?: { id?: string; mime_type?: string; caption?: string };
};
export type AvisoEntrante = {
  entry?: { changes?: { field?: string; value?: { messages?: MensajeMeta[] } }[] }[];
};

/** El texto que queda en el hilo: lo escrito, o qué mandó (nunca el archivo). */
function textoDe(m: MensajeMeta, idioma: 'es' | 'en'): string {
  if (m.type === 'text') return (m.text?.body ?? '').trim();
  if (m.type === 'button') return (m.button?.text ?? '').trim();
  if (m.type === 'interactive')
    return (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '').trim();
  // C-CAMILA-SOPORTE-SIN-PERMISO: el pie de una foto no se lee, salvo si ahí pide que no se usen sus datos con IA.
  const pie = (m.image ?? m.video ?? m.document)?.caption ?? '';
  if (pideSinIa(pie)) return pie.trim();
  if (m.type === 'reaction') {
    const emoji = m.reaction?.emoji?.slice(0, 32);
    return emoji
      ? (idioma === 'es' ? 'Reacción · ' : 'Reaction · ') + emoji
      : idioma === 'es'
        ? 'Quitó una reacción'
        : 'Removed a reaction';
  }
  if (m.type === 'location') {
    const lat = m.location?.latitude,
      lon = m.location?.longitude;
    if (
      typeof lat === 'number' &&
      typeof lon === 'number' &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180
    )
      return MEDIO.location![idioma] + ' ' + lat + ', ' + lon;
  }
  if (m.type === 'contacts')
    return idioma === 'es'
      ? 'Envió un contacto. Pide los datos necesarios por escrito.'
      : 'Sent a contact. Ask for the details in writing.';
  const medio = Object.hasOwn(MEDIO, m.type ?? '') ? MEDIO[m.type ?? ''] : undefined;
  return (medio ?? OTRO)[idioma];
}

export type ResultadoEntrante = {
  wamid: string;
  resultado: 'atendido' | 'repetido' | 'baja' | 'tope' | 'invalido' | 'agotado' | 'candidato';
  persona?: string;
};

/** Procesa los mensajes entrantes de un aviso de Meta (ya con la firma comprobada). */
export async function recibirWhatsappEntrantes(
  env: Env,
  db: D1Database,
  aviso: AvisoEntrante,
  /** C-CAMILA-AUDIO-SIN-ESPERA: dónde sigue lo que tarda (una nota de voz) después de contestar el aviso. */
  fondo?: (trabajo: Promise<unknown>) => void,
): Promise<ResultadoEntrante[]> {
  const r: ResultadoEntrante[] = [];
  for (const entrada of aviso.entry ?? [])
    for (const cambio of entrada.changes ?? []) {
      if (cambio.field && cambio.field !== 'messages') continue;
      for (const m of cambio.value?.messages ?? []) r.push(await uno(env, db, m, fondo));
    }
  return r;
}

/** Cuántas veces se intenta procesar un mismo mensaje (los reintentos de Meta) antes de dejarlo. */
export const MAX_INTENTOS_ENTRANTE = 3;
/** Sin secreto para la huella no hay tope por número: rige este tope general del día. */
export const ENTRANTES_SIN_HUELLA_DIA = 200;
/** Lo de más de 7 días se borra, de a LOTE_LIMPIEZA por vuelta del vigilante. */
export const DIAS_ENTRANTES = 7;
export const LOTE_LIMPIEZA = 200;

/** El secreto de la huella, solo si es válido (32 caracteres o más). */
export const secretoHuella = (env: Env) => {
  const s = env.WHATSAPP_HUELLA_SECRETO ?? '';
  return s.length >= 32 ? s : null;
};

/** HMAC-SHA256 del número con el secreto del servidor (nunca sha256 a secas: se podría adivinar). */
export async function huellaNumero(secreto: string, para: string): Promise<string> {
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const firma = new Uint8Array(
    await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(`whatsapp:${para}`)),
  );
  return [...firma].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * La marca del mensaje. Primera vez: se crea. Reintento de Meta de un mensaje que FALLÓ: se vuelve a
 * intentar (sumando el intento) hasta MAX_INTENTOS_ENTRANTE. Lo demás es un repetido.
 */
async function marcar(db: D1Database, wamid: string, huella: string | null, tipo: string) {
  if (tipo === 'audio') return marcarAudio(db, wamid, huella);
  const nueva = await db
    .prepare('INSERT OR IGNORE INTO whatsapp_entrantes (wamid, numero_hash, tipo) VALUES (?, ?, ?)')
    .bind(wamid, huella, tipo)
    .run();
  if (nueva.meta.changes) return true;
  const otra = await db
    .prepare(
      "UPDATE whatsapp_entrantes SET estado = 'ok', intentos = intentos + 1 WHERE wamid = ? AND estado = 'fallido' AND intentos < ?",
    )
    .bind(wamid, MAX_INTENTOS_ENTRANTE)
    .run();
  return Boolean(otra.meta.changes);
}

/**
 * C-CAMILA-AUDIO-SIN-ESPERA: un audio nace «en_curso» y pasa a «ok» solo al terminar. El reintento de Meta de
 * uno que se atiende no hace nada; el que se cortó antes de quedar apuntado (un minuto sin su fila) sí entra.
 */
async function marcarAudio(db: D1Database, wamid: string, huella: string | null) {
  const r = await db
    .prepare(
      `INSERT INTO whatsapp_entrantes (wamid, numero_hash, tipo, estado) VALUES (?1, ?2, 'audio', 'en_curso')
       ON CONFLICT(wamid) DO UPDATE SET estado = 'en_curso', intentos = intentos + 1
        WHERE intentos < ${MAX_INTENTOS_ENTRANTE} AND (estado = 'fallido' OR (estado = 'en_curso'
          AND creado_en <= datetime('now', '-1 minutes')
          AND NOT EXISTS (SELECT 1 FROM whatsapp_en_curso c WHERE c.wamid = ?1)))`,
    )
    .bind(wamid, huella)
    .run();
  return Boolean(r.meta.changes);
}
/** El audio que no llegó a Camila (pasó el tope, o es la respuesta a un candidato) ya terminó. */
const cerrarAudio = (db: D1Database, m: MensajeMeta, wamid: string) =>
  m.type === 'audio'
    ? db.prepare("UPDATE whatsapp_entrantes SET estado = 'ok' WHERE wamid = ?").bind(wamid).run()
    : null;

/** ¿Pasó el tope del día? Con huella, por número; sin huella, el general. Los intentos cuentan. */
async function pasoElTope(db: D1Database, huella: string | null) {
  const f = huella
    ? await db
        .prepare(
          "SELECT COALESCE(SUM(intentos), 0) AS n FROM whatsapp_entrantes WHERE numero_hash = ? AND creado_en >= datetime('now', '-1 day')",
        )
        .bind(huella)
        .first<{ n: number }>()
    : await db
        .prepare(
          "SELECT COALESCE(SUM(intentos), 0) AS n FROM whatsapp_entrantes WHERE creado_en >= datetime('now', '-1 day') AND numero_hash IS NULL",
        )
        .first<{ n: number }>();
  return Number(f?.n ?? 0) > (huella ? ENTRANTES_POR_NUMERO_DIA : ENTRANTES_SIN_HUELLA_DIA);
}

async function uno(
  env: Env,
  db: D1Database,
  m: MensajeMeta,
  fondo?: (trabajo: Promise<unknown>) => void,
): Promise<ResultadoEntrante> {
  const wamid = String(m.id ?? '').slice(0, 200);
  const para = telefonoE164(`+${String(m.from ?? '').replace(/\D/g, '')}`);
  if (!wamid || !para) return { wamid, resultado: 'invalido' };
  const secreto = secretoHuella(env);
  const huella = secreto ? await huellaNumero(secreto, para) : null;
  if (!huella) console.error('whatsapp: sin WHATSAPP_HUELLA_SECRETO; rige el tope general');
  // La marca va primero: un reintento de Meta (o dos entregas a la vez) no hace nada dos veces.
  if (!(await marcar(db, wamid, huella, String(m.type ?? 'otro').slice(0, 20))))
    return { wamid, resultado: 'repetido' };
  if (await pasoElTope(db, huella)) {
    console.error('whatsapp: se pasó el tope de mensajes del día; no se procesa');
    await pedidoPasadoElTope(env, db, textoDe(m, 'es'), () => personaDeTelefono(db, para)).catch(
      (e: unknown) => guardarError(db, 'WHATSAPP', 'whatsapp/tope', e),
    );
    await cerrarAudio(db, m, wamid);
    return { wamid, resultado: 'tope' };
  }
  try {
    const persona: Persona = await personaDeTelefono(db, para);
    const idioma = persona.idioma === 'en' ? 'en' : 'es';
    const texto = textoDe(m, idioma) || OTRO[idioma];
    // C-CODIGO-LLEGA: «Mi código Divoox: 48213» confirma el celular de la cuenta con ESTE número (sin IA).
    const codigoWa = m.type === 'text' ? codigoDelMensaje(texto) : null;
    if (codigoWa) {
      const v = await verificarDesdeWhatsapp(env, db, para, codigoWa);
      const idiomaR = v.idioma ?? (persona.usuario_id ? idioma : idiomaDelMensaje(texto));
      const respuesta = RESPUESTAS_VERIFICAR[v.resultado][idiomaR];
      await db.batch([
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'persona',
          // El código ya no sirve después, pero igual no queda escrito en el hilo.
          texto: texto.replace(codigoWa, '•'.repeat(codigoWa.length)),
        }),
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'camila',
          texto: respuesta,
          herramienta: 'verificar_whatsapp',
        }),
      ]);
      const salida = await enviarPorCanal(
        env,
        db,
        { ...persona, idioma: idiomaR },
        'whatsapp',
        respuesta,
      );
      if (!salida.enviado)
        await guardarError(
          db,
          'WHATSAPP',
          'whatsapp/verificar',
          new Error(`la respuesta no salió: ${salida.motivo ?? 'sin motivo'}`),
        ).catch(() => undefined);
      return { wamid, resultado: 'atendido', persona: persona.id };
    }
    if (m.type === 'text' && esBaja(texto)) {
      // C-CAMILA-SOPORTE-SIN-PERMISO: un celular sin confirmar ya no abre la cuenta, pero la baja vale igual para
      // toda cuenta que tenga este número: quien lo usa no quiere avisos, y no se le revela nada.
      await db
        .prepare(
          "INSERT OR IGNORE INTO rezagados_bajas (usuario_id, canal) SELECT id, 'whatsapp' FROM usuarios WHERE id = ?1 OR telefono_canonico IN (?2, ?3)",
        )
        .bind(persona.usuario_id, para, para.replace(/\D/g, ''))
        .run();
      const confirma = CONFIRMA_BAJA[idioma];
      await db.batch([
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'persona',
          texto,
        }),
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'camila',
          texto: confirma,
          herramienta: 'baja_whatsapp',
        }),
      ]);
      await enviarPorCanal(env, db, persona, 'whatsapp', confirma);
      return { wamid, resultado: 'baja', persona: persona.id };
    }
    if (m.type === 'text' && persona.usuario_id && permisoDriver(texto)) {
      const verificado = await db
        .prepare(
          "SELECT 1 FROM usuarios WHERE id=? AND rol='repartidor' AND activo=1 AND telefono_verificado_en IS NOT NULL AND ltrim(telefono_canonico,'+')=?",
        )
        .bind(persona.usuario_id, para.replace(/\D/g, ''))
        .first();
      if (
        !verificado ||
        (persona.telefono && persona.telefono.replace(/\D/g, '') !== para.replace(/\D/g, ''))
      )
        return { wamid, resultado: 'invalido' };
      const baja = await db
        .prepare('SELECT 1 FROM rezagados_bajas WHERE usuario_id=?')
        .bind(persona.usuario_id)
        .first();
      const respuesta = baja
        ? idioma === 'en'
          ? 'Your opt-out remains active.'
          : 'Tu baja sigue vigente.'
        : idioma === 'en'
          ? 'Technical alerts requested for 30 days. Reply STOP to opt out.'
          : 'Recibimos tu solicitud de avisos técnicos por 30 días. Responde BAJA para cancelarlos.';
      await db.batch([
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'persona',
          texto,
          herramienta: baja ? 'baja_vigente' : await marcaPermiso(persona.usuario_id, para),
        }),
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'camila',
          texto: respuesta,
          herramienta: 'acuse_driver',
        }),
      ]);
      if (!baja)
        await db
          .prepare(
            "UPDATE trabadas_seguimiento SET estado='en_espera',porque=NULL WHERE conductor_id=? AND cerrado_en IS NULL AND avisos=0 AND porque='sin_canal'",
          )
          .bind(persona.usuario_id)
          .run();
      const resultado = await enviarPorCanal(env, db, persona, 'whatsapp', respuesta);
      if (!resultado.enviado)
        console.error('Camila: acuse de permiso no enviado', resultado.motivo);
      return { wamid, resultado: 'atendido', persona: persona.id };
    }
    // C-CANDIDATO-ESCRIBIRLE: si la Gerencia le escribió a este número desde la ficha de un candidato a
    // Gerente de Zona, su respuesta va al hilo de esa ficha (y a la campana), no a Camila.
    if (await recibirWhatsappCandidato(db, para, texto, wamid)) {
      await atenderPedidoSinIa(env, db, { persona }, texto);
      await cerrarAudio(db, m, wamid);
      return { wamid, resultado: 'candidato', persona: persona.id };
    }
    // C-CAMILA-DOCUMENTOS: la foto o el PDF que Camila le pidió (cédula, fotos del vehículo) entra a SU
    // verificación con la misma función de la app. Si no la estaba esperando, no se baja nada.
    const mediaId =
      m.type === 'image' ? m.image?.id : m.type === 'document' ? m.document?.id : undefined;
    if (mediaId && !pideSinIa(texto)) {
      const turno = await turnoDeFoto(
        { env, db, persona, idioma, sinCuenta: !persona.usuario_id, canal: 'whatsapp' },
        () => bajarMediaWhatsapp(env, mediaId),
      );
      if (turno) {
        const respuesta = formatoDeChat(turno.respuesta);
        // C-CAMILA-RAFAGA: varias fotos seguidas reciben UNA respuesta, la de la última.
        const mensajeId = nuevoId();
        await sentenciaMensaje(db, {
          id: mensajeId,
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'persona',
          texto,
        }).run();
        await esperarRafaga(env);
        if (await llegoOtro(db, persona.id, mensajeId, 'whatsapp'))
          return { wamid, resultado: 'atendido', persona: persona.id };
        await sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'camila',
          texto: respuesta,
          herramienta: turno.herramienta,
        }).run();
        await enviarPorCanal(env, db, persona, 'whatsapp', respuesta);
        return { wamid, resultado: 'atendido', persona: persona.id };
      }
    }
    // C-CAMILA-AUTOMATICOS: un sticker, una reacción, una carita o la respuesta automática de otro
    // negocio se guardan y no se contestan (ni abren caso).
    if (
      m.type === 'sticker' ||
      m.type === 'reaction' ||
      (m.type === 'text' && (soloEmojis(texto) || esRespuestaAutomatica(texto)))
    ) {
      await sentenciaMensaje(db, {
        personaId: persona.id,
        canal: 'whatsapp',
        autor: 'persona',
        texto,
        herramienta: SIN_RESPUESTA,
      }).run();
      // C-CAMILA-AUTOMATICO-CIERRA: el contestador de un negocio no es un caso: si había uno abierto
      // solo por eso, se cierra sin contestar (nunca se le responde a un contestador).
      if (m.type === 'text' && esRespuestaAutomatica(texto))
        await cerrarSiEraContestador(db, persona.id);
      return { wamid, resultado: 'atendido', persona: persona.id };
    }
    // C-CAMILA-ENLACES-RICHARD: Richard (y solo él, por su número) pide un enlace del panel y lo recibe
    // al momento, sin IA. Cualquier otro número sigue a Camila como siempre.
    const enlaces =
      m.type === 'text' ? await respuestaEnlacesRichard(env, db, para, texto, idioma) : null;
    if (enlaces) {
      await db.batch([
        sentenciaMensaje(db, { personaId: persona.id, canal: 'whatsapp', autor: 'persona', texto }),
        sentenciaMensaje(db, {
          personaId: persona.id,
          canal: 'whatsapp',
          autor: 'camila',
          texto: enlaces,
          herramienta: 'enlaces_richard',
        }),
      ]);
      const r = await enviarPorCanal(env, db, persona, 'whatsapp', enlaces);
      // Nunca en silencio: si no salió, queda en los errores del servidor (el canario lo muestra).
      if (!r.enviado)
        await guardarError(
          db,
          'WHATSAPP',
          'whatsapp/enlaces-richard',
          new Error(`no salió: ${r.motivo ?? 'sin motivo'}`),
        ).catch(() => undefined);
      return { wamid, resultado: 'atendido', persona: persona.id };
    }
    // Solo soporte. Las imágenes solicitadas para verificación ya salieron por turnoDeFoto.
    const tipo = m.type;
    const idArchivo =
      tipo === 'audio' || tipo === 'video' || tipo === 'image' || tipo === 'document'
        ? m[tipo]?.id
        : undefined;
    // C-CAMILA-ESCUCHA: la nota de voz se baja y se transcribe; lo que dijo entra al hilo como su
    // mensaje (y se junta con sus otros textos). Si no se pudo, queda la marca y Camila le dice por qué.
    // C-CAMILA-AUDIO-SIN-ESPERA: se apunta aquí y se atiende aparte; si se corta, el reloj lo retoma.
    if (tipo === 'audio') {
      await apuntarAudio(db, { wamid, personaId: persona.id, mediaId: idArchivo, marca: texto });
      const trabajo = atenderAudio(env, db, wamid).catch((e: unknown) =>
        guardarError(db, 'WHATSAPP', 'whatsapp/audio', e).catch(() => undefined),
      );
      if (fondo) fondo(trabajo);
      else await trabajo;
      return { wamid, resultado: 'atendido', persona: persona.id };
    }
    await recibirMensaje(env, db, persona, 'whatsapp', texto, {
      medioWa:
        tipo && idArchivo && /^[A-Za-z0-9_-]{1,80}$/.test(idArchivo)
          ? { tipo, id: idArchivo }
          : undefined,
      // Un número sin cuenta se atiende como visitante: sin herramientas ni datos de cuenta.
      sinCuenta: !persona.usuario_id,
    });
    return { wamid, resultado: 'atendido', persona: persona.id };
  } catch (e) {
    // Queda «fallido» con su intento contado: Meta reintenta, pero como mucho MAX_INTENTOS_ENTRANTE
    // veces (un mensaje que siempre falla no repite el gasto de IA sin fin).
    const f = await db
      .prepare(
        "UPDATE whatsapp_entrantes SET estado = 'fallido' WHERE wamid = ? RETURNING intentos",
      )
      .bind(wamid)
      .first<{ intentos: number }>()
      .catch(() => null);
    if (Number(f?.intentos ?? 0) >= MAX_INTENTOS_ENTRANTE) {
      await guardarError(db, 'WHATSAPP', 'whatsapp/entrante', e).catch(() => undefined);
      return { wamid, resultado: 'agotado' };
    }
    throw e;
  }
}

/**
 * Borra lo de más de DIAS_ENTRANTES días, de a LOTE_LIMPIEZA por vuelta del vigilante (por el índice
 * de fecha). Sin nada viejo, no escribe nada.
 */
export async function limpiarEntrantes(db: D1Database): Promise<number> {
  const r = await db
    .prepare(
      `DELETE FROM whatsapp_entrantes WHERE wamid IN (
         SELECT wamid FROM whatsapp_entrantes WHERE creado_en < datetime('now', '-${DIAS_ENTRANTES} days') LIMIT ${LOTE_LIMPIEZA})`,
    )
    .run();
  return Number(r.meta.changes ?? 0);
}

/**
 * La pieza `whatsappEntrante` del canario, sin leer la base: «pendiente» sin WhatsApp; «atrasado» si
 * falta el secreto de la huella (rige solo el tope general por día); «ok» con todo.
 */
export function saludWhatsappEntrante(env: Env): 'ok' | 'pendiente' | 'atrasado' {
  if (!whatsappConfigurado(env) || !env.META_APP_SECRET) return 'pendiente';
  return secretoHuella(env) ? 'ok' : 'atrasado';
}
