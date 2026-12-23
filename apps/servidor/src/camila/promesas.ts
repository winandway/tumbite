import { normalizar } from './conocimiento';

/**
 * C-CAMILA-PROMESA-CON-CASO (23 dic 2026, Gerencia: de 11 respuestas tipo «le paso tu caso al equipo»,
 * 10 no abrieron ningún caso) — todos los países. Lo que el modelo escribe se mira frase por frase:
 * - PROMESA: dice que pasa el caso al equipo, que lo deja reportado o que el equipo ya lo tiene. El
 *   cerebro abre el caso ANTES de mandarla; si no se pudo abrir, la frase no sale.
 * - OFERTA: lo pregunta («¿te lo paso al equipo?»). No abre nada: el caso se abre cuando la persona
 *   dice que sí (`aceptaLaOferta`), también sin IA.
 * - Lo que solo informa («eso lo confirma el equipo», «el equipo revisa tus papeles») no es promesa.
 */
const EQUIPO = '(equipo|soporte|companer[oa]s?|persona del equipo)';

/** «Le paso tu caso al equipo», «ya lo dejo reportado», «abrí un caso»: algo que Camila dice que hace. */
const HACE: RegExp[] = [
  new RegExp(
    `\\b(?<!cada |el |un |este |primer |segundo |ese )(paso|pase|pasare|envio|envie|mando|mande|reporto|(lo|la) reporte)\\b.{0,70}\\b${EQUIPO}\\b`,
  ),
  /\bya (se )?(lo|la|les|le) pase\b/,
  new RegExp(`\\b(voy a|vamos a) (pasar|reportar|enviar|mandar)\\w*\\b.{0,70}\\b${EQUIPO}\\b`),
  /\b(abri|abro|abrire|voy a abrir) (un|tu|el) (caso|reporte|ticket)\b/,
  /\b(dejo|deje|dejare) (tu |el |un )?(caso|reporte) (abierto|anotado|creado|listo)\b/,
  /\b(lo|la) (dejo|deje|dejare) (reportad|anotad|registrad)[oa]\b/,
  /\b(sumo|agrego|anado|dejo claro) .{0,20}\b(al|en el) (reporte|caso)\b/,
  /\bi (ve |have |ll |will |m |am )?(just )?(pass|passed|passing|sent|send|sending|report|reported|reporting|forward|forwarded|forwarding|escalate|escalated)\b.{0,60}\bteam\b/,
  /\bi (ve |have |ll |will )?(just )?(open|opened) (a|your) (case|report|ticket)\b/,
];
/** «El caso queda con el equipo», «ya está en el reporte»: afirma que el equipo ya lo tiene. */
const YA_LO_TIENE: RegExp[] = [
  /\b(tu|el|este) (caso|reporte) (ya )?(queda|quedo|esta) (con|en manos|abiert|anotad|registrad|en revision)/,
  new RegExp(
    `\\b(ya )?(queda|quedo|sigue) (anotad|reportad|registrad)[oa]\\b.{0,60}\\b(${EQUIPO}|contactar|abre)\\b`,
  ),
  /\b(ya )?(esta|sigue|va) en el (mismo )?reporte\b/,
  new RegExp(
    `\\bya (lo|la) tiene (el|la) ${EQUIPO}\\b|\\b${EQUIPO}( tecnico)? (que )?ya tiene (tu|el) (caso|reporte)\\b`,
  ),
  new RegExp(
    `\\b${EQUIPO}( tecnico)?( de soporte)? (que )?(te|le) (escrib|respond|contest|contact)\\w*\\b.{0,20}\\b(por aqui|por este chat|aqui mismo)\\b`,
  ),
  /\byour (case|report) (is|has been) (now )?(with|opened|in)\b/,
  /\bteam (already has|will (reply|write|get back|contact)\b.{0,20}\b(here|this chat))\b/,
];
/** En chino («我已转交给团队»), que `normalizar` no conserva. */
const EN_CHINO =
  /(转交|转给|反馈给|提交给|上报|转达).{0,14}(团队|同事|客服|技术)|(团队|同事|客服).{0,6}(会|将).{0,6}(回复|联系)/;
/** Lo que depende de algo que la persona todavía no dijo («si quieres, le paso…», «dime y lo paso»). */
const CONDICIONAL =
  /\b(si (quieres|prefieres|deseas|gustas|te parece|sigue|vuelve|al |algo|no te|ya )|cuando quieras|dime y|avisame y|if (you|it)|let me know and)\b|如果/;
/** «Escribe aquí y el equipo te lo pasa»: le pide a la persona que lo haga ella. */
const LE_TOCA_A_LA_PERSONA =
  /^(por este mismo chat )?(escribe|escribelo|escribenos|manda|write|send)\b/;

const FRASES = /(?<=[.!?…:])\s+(?=[\p{L}¿¡«"(])|(?<=[。！？])|\n+/u;
const frases = (texto: string) => texto.split(FRASES).filter((f) => f.trim());
const pregunta = (f: string) => /[?？]\s*["»)]?\s*$/.test(f.trim()) || /^\s*¿/.test(f);

export type Promesa = 'hace' | 'ya_lo_tiene';

/** Qué promete UNA frase (null: nada). */
function deLaFrase(f: string): Promesa | null {
  // El número de un reporte de fallo («F-ABCDE») ya es un caso abierto de verdad.
  if (pregunta(f) || /\bF-[A-Z0-9]{4,}\b/.test(f)) return null;
  const t = normalizar(f);
  if (CONDICIONAL.test(t) || CONDICIONAL.test(f) || LE_TOCA_A_LA_PERSONA.test(t)) return null;
  if (HACE.some((r) => r.test(t)) || EN_CHINO.test(f)) return 'hace';
  return YA_LO_TIENE.some((r) => r.test(t)) ? 'ya_lo_tiene' : null;
}

/** Lo que promete el texto entero: «hace» manda sobre «ya lo tiene». */
export function promesaDe(texto: string): Promesa | null {
  const p = frases(texto).map(deLaFrase);
  return p.includes('hace') ? 'hace' : p.includes('ya_lo_tiene') ? 'ya_lo_tiene' : null;
}

/** El texto sin las frases que prometen (cuando el caso no se pudo abrir). */
export const sinPromesas = (texto: string) =>
  texto
    .split('\n')
    .map((r) =>
      r.trim()
        ? frases(r)
            .filter((f) => !deLaFrase(f))
            .join(' ')
        : '',
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const OFRECE = [
  /\b(te|se) (lo|la) paso\b(?! asi)/,
  new RegExp(`\\b(paso|reporto|reporte|pase|deje|dejo|anoto|anote)\\b.{0,70}\\b${EQUIPO}\\b`),
  /\b(deje|dejo|abra|abro) (tu|un|el) caso\b/,
  /\b(want|like) me to (pass|send|report|open)\b.{0,60}\b(team|case|report)\b|\bshould i (pass|send|report|open)\b/,
];
/** ¿Terminó preguntando si pasa el caso al equipo? («¿Te lo paso ahora al equipo?») */
export const ofrecePasarlo = (texto: string) => {
  const p = frases(texto).filter(pregunta).at(-1);
  if (!p) return false;
  const t = normalizar(p);
  if (!OFRECE.some((r) => r.test(t))) return false;
  // «¿Te lo paso?» a secas también se dice de un texto o un enlace: tiene que hablar del equipo.
  return new RegExp(`\\b(${EQUIPO}|caso|reporte|team|case|report)\\b`).test(normalizar(texto));
};

const ACEPTA =
  /^(si|sii+|sip|claro|ok|okay|okey|oki|dale|bueno|bien|esta bien|perfecto|de acuerdo|por favor|porfa|pasalo|pasaselo|hazlo|reportalo|yes|yeah|yep|sure|please|go ahead|do it)\b/;
/** Un «sí» corto a esa oferta («sí, por favor»); «sí pero ya lo resolví» sigue su conversación. */
export const aceptaLaOferta = (escrito: string) => {
  const t = normalizar(escrito);
  return ACEPTA.test(t) && t.split(' ').length <= 6 && !/\b(no|pero|not|but|don t)\b/.test(t);
};
