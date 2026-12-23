import { detectarFallo } from './fallos';
import { normalizar } from './conocimiento';
import { SIN_RESPUESTA } from './rafaga';

/**
 * C-CAMILA-FOTO-WHATSAPP (23 dic 2026, Gerencia: las 59 fotos de diez días recibieron «Ya tengo tus
 * documentos») — todos los países. El hilo anota la foto como «(mandó una foto)» y esa marca, que
 * escribe el SERVIDOR, se leía como si la persona dijera «mando una foto de mi documento».
 * - La marca nunca es una petición de la persona: se separa de lo que ella escribió.
 * - Foto sola: se le pregunta qué pasó y en qué pantalla. Si ya había contado un problema, o lo cuenta
 *   con la foto, su caso se abre y el equipo puede abrir la foto desde la bandeja.
 * - La foto NO se baja ni se manda a ningún modelo. Si Camila estaba pidiendo un documento, la toma
 *   `turnoDeFoto` antes de llegar aquí, como siempre.
 */
const MARCA =
  /^\((mand[oó] (una foto|un video|un documento)|sent a (photo|video|document))\)[ \t]*/gim;

export const PIDE_CONTEXTO = 'pide_contexto_foto';

/** Lo que la persona escribió, sin las marcas del servidor, y si mandó algún archivo para mirar. */
export function separarFoto(escrito: string) {
  const texto = escrito
    .replace(MARCA, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
  return { hay: texto !== escrito.trim(), texto };
}

export const QUE_PASO = {
  es: 'Recibí tu archivo, pero por este chat no puedo ver lo que muestra.\n\n¿Me escribes qué pasó y en qué pantalla de la app lo viste?',
  en: 'I got your file, but I can’t see what it shows in this chat.\n\nCould you write what happened and which screen of the app you saw it on?',
} as const;
/** Al conductor que todavía debe una foto de su registro, además se le dice cómo mandarla. */
export const O_ES_UN_DOCUMENTO = {
  es: 'Si es un documento de tu registro, escribe «quiero mandar mis documentos» y te digo cuál falta.',
  en: 'If it is a document for your sign-up, write “send documents” and I will tell you which one is missing.',
} as const;
export const FOTO_CON_CASO = {
  es: 'Gracias por contarme. Ya abrí tu caso para el equipo de soporte: desde ahí pueden ver lo que mandaste.\n\nUna persona te responde por aquí.',
  en: 'Thank you for telling me. I opened your case for the support team: they can see what you sent from there.\n\nA person will reply here.',
} as const;

/** Ya tiene un caso abierto (o acaba de contar el problema y ya estaba abierto). */
export const FOTO_EN_TU_CASO = {
  es: 'Recibí lo que mandaste y queda en tu caso: el equipo de soporte lo puede ver desde ahí.',
  en: 'I got what you sent and it stays in your case: the support team can see it from there.',
} as const;
/** Va debajo de la respuesta de Camila cuando el problema llegó con una foto. */
export const TAMBIEN_CON_CASO = {
  es: 'También abrí tu caso con lo que mandaste: el equipo de soporte lo mira y te responde por aquí.',
  en: 'I also opened your case with what you sent: the support team will look at it and reply here.',
} as const;
export const SIN_EXPLICAR = 'Mandó una foto por WhatsApp y no explicó qué pasó';

const PROBLEMA =
  /\b(no (me |se |le |la |lo |quiere |puedo |deja |ha )*(abre|abrir|carga\w*|deja|sale|aparece|refleja|registr\w*|funciona|sirve|suena|conect\w*|entra\w*|llega\w*|permite|guarda\w*|acepta\w*|ve|veo|puedo|quiere)|error\w*|falla\w*|fallo|problemas?|inconvenientes?|se (me )?(cierra|cerro|traba|trabo|pega|pego|congela|congelo|quedo|queda|sale)|no puedo|doesn t|won t|can t|cannot|isn t|not working|crash\w*|stuck|frozen|issue|problem)\b/;
/** La pantalla vacía o negra («en blanco», «se pone negra», «blank»); «mi moto es negra» no. */
const PANTALLA_VACIA =
  /\b(en blanco|en negro|(pantalla|mapa|app|pone|queda|ve|sale|aparece) [a-z ]{0,20}(negr[oa]|blanc[oa]|vaci[oa])|blank|(black|white|empty) screen)\b/;
/** En chino, que `normalizar` no conserva: no abre, no puede, error, se cierra, pantalla negra o blanca. */
const PROBLEMA_ZH =
  /打不开|打不開|不能|无法|無法|错误|錯誤|闪退|閃退|卡住|黑屏|白屏|空白|失败|失敗|没反应/;
/** «No hay problema, gracias»: nombra la palabra, pero no cuenta ninguno. */
const SIN_PROBLEMA =
  /\b((no hay|no tengo|sin|ya no hay|ya no tengo) (ningun )?(problemas?|inconvenientes?|error(es)?)|(no|not a) (problem|issue)s?)\b/g;
/** ¿Cuenta algo que falla? Una pregunta de cómo se hace («¿cómo recargo?») no lo es. */
export const cuentaProblema = (texto: string) => {
  const t = normalizar(texto).replace(SIN_PROBLEMA, ' ');
  return (
    Boolean(texto) &&
    (detectarFallo(t) !== null ||
      PROBLEMA.test(t) ||
      PANTALLA_VACIA.test(t) ||
      PROBLEMA_ZH.test(texto))
  );
};

/** «Así», «la viste», «me aparece así»: la explicación es la foto, y esa la mira el equipo. */
const SENALA =
  /^(y )?(asi( como)?|eso|esto|ahi|mira|mire|vea|ve|(la|lo) (viste|vio|ves|ve)|(ya )?(la|lo) (viste|vio)|(a mi )?(me|se) (aparece|sale|ve|pone) (asi|eso|esto)|eso (me )?(sale|aparece)|yo abro y (asi|a si) se ve|like this|this|did you see it|see)( (la|lo|foto|captura|imagen|ahi))*$/;
export const senalaLaFoto = (texto: string) => SENALA.test(normalizar(texto));

/** El problema que ya había contado en la última media hora (el más nuevo), si lo hubo. */
export async function problemaReciente(db: D1Database, personaId: string) {
  const { results } = await db
    .prepare(
      `SELECT texto FROM camila_mensajes WHERE persona_id = ? AND autor = 'persona'
          AND COALESCE(herramienta, '') <> ? AND creado_en >= datetime('now', '-30 minutes')
        ORDER BY creado_en DESC, rowid DESC LIMIT 8`,
    )
    .bind(personaId, SIN_RESPUESTA)
    .all<{ texto: string }>();
  for (const m of results) {
    const { texto } = separarFoto(m.texto);
    if (cuentaProblema(texto)) return texto;
  }
  return null;
}
