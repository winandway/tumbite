import { normalizar } from './conocimiento';
import { esCasoDeDinero } from './dinero';
import { detectarFallo } from './fallos';
import { cortesiaDe, estaMolesta } from './identidad';

/**
 * C-CAMILA-FOTO-NO-ES-PAPEL (27 dic 2026) — todos los países. Lo que alguien manda por WhatsApp y no es texto
 * queda en el hilo con una nota nuestra: «(mandó una foto)». Esa nota la escribe el sistema: NUNCA son palabras
 * de la persona. Toda regla que lea lo que la persona dijo pasa antes por `sinMarcas`.
 */
export const MEDIO: Record<string, { es: string; en: string }> = {
  image: { es: '(mandó una foto)', en: '(sent a photo)' },
  audio: { es: '(mandó un audio)', en: '(sent an audio message)' },
  voice: { es: '(mandó un audio)', en: '(sent an audio message)' },
  video: { es: '(mandó un video)', en: '(sent a video)' },
  document: { es: '(mandó un documento)', en: '(sent a document)' },
  sticker: { es: '(mandó un sticker)', en: '(sent a sticker)' },
  location: { es: '(mandó una ubicación)', en: '(sent a location)' },
};
export const OTRO = {
  es: '(mandó algo que no se puede leer aquí)',
  en: '(sent something we cannot read here)',
};
const FOTOS = new Set(['(mandó una foto)', '(sent a photo)']);
const PAPEL_O_FOTO = new Set([...FOTOS, '(mandó un documento)', '(sent a document)']);
export const TODAS_LAS_MARCAS = [...Object.values(MEDIO), OTRO].flatMap((x) => Object.values(x));
const MARCAS = new Set(TODAS_LAS_MARCAS);

const lineas = (t: string) =>
  t
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
/** Solo lo que la persona escribió. */
export const sinMarcas = (t: string) =>
  lineas(t).some((x) => MARCAS.has(x))
    ? lineas(t)
        .filter((x) => !MARCAS.has(x))
        .join('\n')
    : t;
/** Mandó archivos y no escribió nada. */
export const soloMarcas = (t: string) => {
  const l = lineas(t);
  return l.length > 0 && l.every((x) => MARCAS.has(x));
};
export const traeFotoOPapel = (t: string) => lineas(t).some((x) => PAPEL_O_FOTO.has(x));

const HABLA_DE_PAPELES =
  /\b(?:cedula|licencia|papel|papeles|documentos?|identificacion|carnet|placa|poliza|license|documents?|paperwork|(?:foto|photo) (?:de|del|of) (?:la |el |mi |my |the )?(?:moto|carro|vehiculo|cara|motorcycle|car|vehicle|face))\b/;

/** «No me aparece», «no puedo», «no suena»: contó algo que le va mal, no solo una pregunta. */
const ALGO_VA_MAL =
  /\b(?:no (?:me|se(?! (?:si|preocup\w+|apur\w+|molest\w+)\b)|lo|la|le|les|nos|puedo|pude|podemos|he|han|hay|abre|carga|suena|sale|sirve|funciona|aparece|llega|encuentro|logro|veo|recibo)|sigue igual|se queda|se cierra|se traba|error|problema|falla|can ?t|cannot|couldn ?t|doesn ?t|didn ?t|not working|won ?t|problem)\b/;
const cuentaUnProblema = (t: string) =>
  Boolean(detectarFallo(t)) ||
  esCasoDeDinero(t) ||
  estaMolesta(t) ||
  ALGO_VA_MAL.test(normalizar(t));
/** «No me deja subir la licencia»: su problema ES el papel, y la foto que manda es ese papel. */
const deSusPapeles = (t: string) => HABLA_DE_PAPELES.test(normalizar(t)) && !esCasoDeDinero(t);
/**
 * Un tema propio. Una pregunta sin ninguno de estos («¿así está bien?», «¿ya llegó?») es de la misma foto: ante la
 * duda, la foto sigue siendo el papel que falta.
 */
const TEMA_PROPIO =
  /\b(?:viajes?|carreras?|pasajer[oa]s?|clientes?|pedidos?|pagos?|pagar|pagan|cobr\w+|cuesta|precios?|tarifas?|comision(?:es)?|saldo|recarg\w+|retir\w+|dinero|bono|regalo|promocion|mascotas?|casco|ciudad|zona|direccion|mapa|horario|oficina|equipo|rides?|trips?|passengers?|customers?|orders?|pay\w*|charge\w*|cost|prices?|fees?|balance|top ?up|withdraw\w*|money|pets?|helmet|city|address|map|office)\b/;
/** Lo que escribió junto con el archivo pide otra respuesta: un problema o una pregunta con tema propio. */
export const pideOtraCosa = (t: string) =>
  !deSusPapeles(t) && (cuentaUnProblema(t) || (/[¿?]/.test(t) && TEMA_PROPIO.test(normalizar(t))));

/**
 * De qué venía hablando por WhatsApp (dos horas), en sus palabras y sin saludos.
 * `problema`: contó algo que le va mal. `papeles`: lo último que le va mal es mandar un documento.
 */
export async function deQueVenia(db: D1Database, personaId: string) {
  const { results } = await db
    .prepare(
      `SELECT texto FROM camila_mensajes WHERE persona_id = ? AND canal = 'whatsapp' AND autor = 'persona'
          AND COALESCE(herramienta, '') <> 'sin_respuesta' AND creado_en >= datetime('now', '-2 hours') ORDER BY creado_en DESC, rowid DESC LIMIT 12`,
    )
    .bind(personaId)
    .all<{ texto: string }>();
  const dichos = results
    .map((m) => sinMarcas(m.texto).trim())
    .filter((x) => x && !cortesiaDe(x))
    .reverse();
  const conto = dichos.join('\n').slice(-1500);
  const problemas = dichos.filter(cuentaUnProblema);
  return {
    conto,
    problema: problemas.length > 0,
    papeles: deSusPapeles(problemas.at(-1) ?? ''),
  };
}

/** ¿Mandó hace poco algo que Camila no puede abrir? Entonces no puede hablar como si lo hubiera visto. */
export async function mandoArchivo(db: D1Database, personaId: string) {
  return Boolean(
    await db
      .prepare(
        `SELECT 1 FROM camila_mensajes WHERE persona_id = ?1 AND canal = 'whatsapp' AND autor = 'persona'
            AND creado_en >= datetime('now', '-1 days') AND texto IN (SELECT value FROM json_each(?2)) LIMIT 1`,
      )
      .bind(personaId, JSON.stringify(TODAS_LAS_MARCAS))
      .first(),
  );
}

/** Lo que el modelo tiene que saber de esas notas. */
export const REGLA_DE_ARCHIVOS =
  '- «(mandó una foto)», «(mandó un audio)», «(mandó un video)» y «(mandó un documento)» las escribe el sistema: significan que mandó un archivo y que NO lo pudiste abrir. Nunca contestes como si lo hubieras visto u oído ni describas lo que trae. Sigue con el problema del que venía hablando: di con sencillez que no lo puedes abrir y pregunta en una línea qué dice la pantalla; si ya te lo contó, no se lo vuelvas a preguntar. Un archivo nunca confirma un pago ni un documento.';

const ARCHIVO =
  '(?:foto|imagen|captura|pantallazo|video|documento|audio|photo|picture|image|screenshot|document)';
const NO_LA_VIO =
  /\b(?:no|sin|tampoco|nunca) (?:la |lo |te |me |se )?(?:puedo |pude |logro |alcanzo a |podemos )?(?:ver|veo|vi|abrir|abro|abre|leer|revisar|llega|llego)\b|\b(?:can ?t|cannot|can not|couldn ?t|unable to|don ?t|didn ?t) (?:see|open|view|read)\b/;
const FINGE = [
  /\blo que (?:me )?(?:muestras|ensenas|mandaste|enviaste|se ve|veo)\b/,
  new RegExp(
    `\\b(?:vi|veo|vimos|vemos|revise|reviso|mire|miro|abri|lei|recibi y revise) (?:en )?(?:tu|la|el|esa|ese|las|tus) ${ARCHIVO}s?\\b`,
  ),
  new RegExp(
    `\\b(?:en|segun|por) (?:tu|la|el|esa|ese) ${ARCHIVO}\\b.{0,30}\\b(?:se ve|se nota|veo|aparece|sale|dice|muestra)\\b`,
  ),
  new RegExp(
    `\\b(?:tu|la|el|esa|ese) ${ARCHIVO} (?:que \\w+ )?(?:muestra|dice|indica|confirma)\\b`,
  ),
  /\bwhat you ?(?:re|are)? ?show(?:ing)?\b/,
  new RegExp(
    `\\b(?:i )?(?:can see|see|saw|looked at|checked|reviewed) (?:in |from |on )?(?:your|the|that) ${ARCHIVO}\\b`,
  ),
  new RegExp(`\\b(?:see|saw)\\b.{0,40}\\b(?:in|on|from) (?:your|the|that) ${ARCHIVO}\\b`),
  /\b(?:ahi|aqui) veo\b.{0,30}\b(?:sale|aparece|dice)\b/,
  new RegExp(`\\b(?:your|the|that) ${ARCHIVO} (?:shows|says|confirms|indicates)\\b`),
  new RegExp(
    `\\b(?:in|from|on) (?:your|the|that) ${ARCHIVO}\\b.{0,30}\\b(?:i see|it says|shows)\\b`,
  ),
];
/** Lo que consta en su cuenta sí lo puede leer: no habla del archivo que mandó. */
const DE_SU_CUENTA =
  /\b(?:en tu (?:cuenta|verificacion)|(?:in|on) your (?:account|verification))\b/;
const IMAGEN = /\b(?:foto|imagen|captura|pantallazo|photo|picture|image|screenshot)\b/;
/** Lo que queda tras quitar una frase inventada tiene que decir algo por sí solo. */
const MINIMO_UTIL = 40;
/** Quita las frases que hablan como si hubiera visto el archivo; null si no queda nada útil. */
export function sinFingirQueVio(respuesta: string): string | null {
  let quito = false;
  const partes = respuesta.split(/(\n+|(?<=[.!?…])\s+)/);
  const limpio = partes
    .filter((p) => {
      const n = normalizar(p);
      if (
        NO_LA_VIO.test(n) ||
        (DE_SU_CUENTA.test(n) && !IMAGEN.test(n)) ||
        !FINGE.some((r) => r.test(n))
      )
        return true;
      quito = true;
      return false;
    })
    .join('');
  if (!quito) return respuesta;
  const queda = limpio.replace(/\n{3,}/g, '\n\n').trim();
  return queda.length >= MINIMO_UTIL ? queda : null;
}

/** Lo que contesta el código a un archivo cuando la persona no venía contando un problema. */
export const preguntaPorArchivo = (texto: string, idioma: 'es' | 'en') => {
  const foto = lineas(texto).every((x) => FOTOS.has(x));
  if (idioma === 'en')
    return `I got your ${foto ? 'photo' : 'file'}, but I can’t open it from here. What does the screen say, or what do you need help with?`;
  return foto
    ? 'Me llegó tu foto, pero desde aquí no la puedo abrir. ¿Qué dice la pantalla o en qué te ayudo?'
    : 'Me llegó tu archivo, pero desde aquí no lo puedo abrir. ¿Qué dice o en qué te ayudo?';
};
const ARCHIVO_AL_CASO = {
  es: 'Me llegó lo que mandaste y quedó junto a lo que me contaste. Desde aquí no lo puedo abrir, pero el equipo sí lo puede ver y te responde por aquí.',
  en: 'I got what you sent and it is now with what you told me. I can’t open it from here, but the team can see it and will reply right here.',
};
/** Una ubicación, un contacto, un sticker: el archivo no se guarda, así que no se dice que el equipo lo ve. */
const SIN_ARCHIVO_AL_CASO = {
  es: 'Lo que mandaste no se puede leer por aquí, pero lo que me contaste ya lo tiene el equipo y te responde por este chat.',
  en: 'What you sent can’t be read here, but the team already has what you told me and will reply in this chat.',
};
const NO_SE_GUARDA = new Set(
  [MEDIO.sticker, MEDIO.location, OTRO].flatMap((x) => Object.values(x!)),
);
export const alCaso = (texto: string) =>
  lineas(texto).some((x) => NO_SE_GUARDA.has(x)) ? SIN_ARCHIVO_AL_CASO : ARCHIVO_AL_CASO;
/** Así queda marcada la respuesta a un archivo: no cuenta como problema resuelto. */
export const MARCA_ARCHIVO = 'archivo_sin_ver';
