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
const EQUIPO = '(equipo|soporte|companer[oa]s?|persona (del|de mi|de nuestro) equipo)';

/**
 * La frase lista para mirar. Dos cosas que `normalizar` borraría cambian lo que significa:
 * - «pasé» (ya lo hizo) y «pase» (que lo haga usted): la é final del verbo queda como «e1».
 * - «Sí, ya le pasé…» no es una condición («si quieres…»): el «sí» que afirma se quita.
 * Un correo que empieza por «soporte» no es el equipo recibiendo nada.
 */
const preparar = (f: string) =>
  normalizar(
    f
      .replace(/\S+@\S+/g, ' ')
      .replace(/(?<!\p{L})(sí|si(?=\s*,))(?!\p{L})/giu, ' ')
      .replace(/(\p{L}{2,})é(?!\p{L})/giu, '$1e1'),
  );

const RAIZ = '(pas|envi|mand|report|escal|inform|avis|notific|comunic|traslad|remit|transfier)';
/** «Paso», «pasé», «pasaré»: Camila en primera persona. El paso de una guía («el siguiente paso») no. */
const YO = `(?<!\\b(cada|el|un|este|ese|primer|segundo|tercer|ultimo|siguiente|proximo|otro|paso a) )\\b(${RAIZ}o|(pas|envi|mand|report|escal|inform|avis|notifiqu|comuniqu|traslad)e1|(pas|envi|mand|report|escal|inform|avis|notific|comunic)are1)\\b`;
/** «He pasado», «acabo de pasar», «voy a escalar», «estoy pasando». */
const PERIFRASIS = `\\b(he|hemos|acabo de|acabamos de|voy a|vamos a|estoy|estamos) ${RAIZ}(ado|ido|ar|ir|ando|iendo)(lo|la|le|les|los|las|selo|sela)?\\b`;
/** Al equipo, y no «unirte al equipo» ni «a tu equipo» (el del conductor). */
const AL_EQUIPO = `(?<!\\b(un|entr|pertene|invit|sum|incorpor|agreg|ingres)\\w{0,8} )\\b(al|a|a la|a una?|a mis?|con|con el|con la|con una?|con mis?|para (que )?el|para (que )?la) ${EQUIPO}\\b`;
const LO_SUYO =
  '(caso|reporte|problema|consulta|pregunta|solicitud|mensaje|conversacion|situacion|queja|reclamo|captura|foto|pedido|interes|datos|informacion|postulacion|esto|eso|todo)';

/** Lo que ya hizo («ya le pasé tu caso»): lo que venga después («si quieres, sigue contándome») no lo quita. */
const HECHO: RegExp[] = [
  new RegExp(`(e1|\\b(he|hemos) ${RAIZ}\\w+|\\bacab(o|amos) de ${RAIZ}\\w+)\\b.{0,70}${AL_EQUIPO}`),
  /\bya (se )?(lo|la|les|le) pase1\b/,
  /\babri (un|tu|el) (caso|reporte|ticket)\b/,
  /\b(ya (lo|la) (reporte1|escale1)|(reporte1|escale1) (tu|el|este|la|lo que))\b/,
];
/** «Le paso tu caso al equipo», «ya lo dejo reportado», «abrí un caso»: algo que Camila dice que hace. */
const HACE: RegExp[] = [
  ...HECHO,
  // Directo: «le paso al equipo…», «ya avisé al equipo».
  new RegExp(`${YO} (ya |ahora |ahora mismo |enseguida )?${AL_EQUIPO}`),
  // Con lo suyo en medio: «le paso tu caso … al equipo». «Te paso el enlace…» se lo da a la persona.
  new RegExp(`(?<!\\bte )${YO}.{0,40}\\b${LO_SUYO}\\b.{0,50}${AL_EQUIPO}`),
  new RegExp(`\\b(lo|la|los|las) ${YO}.{0,40}${AL_EQUIPO}`),
  new RegExp(`${PERIFRASIS}.{0,70}${AL_EQUIPO}`),
  // Al revés: «al equipo ya le paso tu caso».
  new RegExp(`${AL_EQUIPO} (ya |ahora )?(le |se lo |se la )${YO}`),
  /\b(abro|abrire1|voy a abrir) (un|tu|el) (caso|reporte|ticket)\b/,
  /\b(dejo|deje1|dejare1) (tu |el |un )?(caso|reporte) (abierto|anotado|creado|listo)\b/,
  new RegExp(`\\b(dejo|deje1|dejare1) en manos (del|de la|de mi|de nuestro) ${EQUIPO}\\b`),
  /\b(lo|la) (dejo|deje1|dejare1) (reportad|anotad|registrad)[oa]\b/,
  /\b(sumo|agrego|anado|dejo claro) .{0,20}\b(al|en el) (reporte|caso)\b/,
  /\bi (ve |have |ll |will |m |am )?(just )?(pass|passed|passing|sent|send|sending|report|reported|reporting|forward|forwarded|forwarding|escalate|escalated|share|shared|notify|notified|tell|told|let)\b.{0,60}\b(team|to support)\b/,
  /\bi (ve |have |ll |will )?(just )?(open|opened) (a|your) (case|report|ticket)\b/,
];
/** «El caso queda con el equipo», «ya está en el reporte»: afirma que el equipo ya lo tiene. */
const YA_LO_TIENE: RegExp[] = [
  /\b(tu|el|este) (caso|reporte) (ya )?(queda|quedo|esta) (con|en manos|abiert|anotad|registrad|en revision)/,
  new RegExp(
    `\\b(ya )?(queda|quedo|sigue) (anotad|reportad|registrad)[oa]\\b.{0,60}\\b(${EQUIPO}|contactar|abre)\\b`,
  ),
  /\b(ya )?(esta|sigue|va) en el (mismo )?reporte\b/,
  /\bya (esta|quedo|queda) (reportad|escalad)[oa]\b/,
  new RegExp(`\\b${EQUIPO}( tecnico)? (lo|la) (va a revisar|revisara1?|esta revisando)\\b`),
  new RegExp(
    `\\bya (lo|la) tiene (el|la) ${EQUIPO}\\b|\\b${EQUIPO}( tecnico)? (que )?ya tiene (tu|el) (caso|reporte)\\b`,
  ),
  new RegExp(
    `\\b${EQUIPO}( tecnico)?( de soporte)? (que )?(te|le) (escrib|respond|contest|contact|avis)\\w*\\b.{0,20}\\b(por aqui|por este chat|aqui mismo)\\b`,
  ),
  // «El equipo te va a contactar», «se pondrá en contacto contigo».
  new RegExp(
    `\\b${EQUIPO}( tecnico)?( de soporte)? (que )?((te|le) (va a |van a )?(contactar|escribir|responder|contestar|llamar)\\w*|se (va a |van a )?(pondra|poner|comunicar)\\w* (en contacto|contigo|con usted))\\b`,
  ),
  /\byour (case|report) (is|has been) (now )?(with|opened|in)\b/,
  /\bteam (already has\b.{0,20}\b(this|your|it)|(will|is going to) (reply|write|get back|contact|reach out|call)( to)? you|will (reach out|be in touch))\b/,
];
/** En chino («我已转交给团队»), que `normalizar` no conserva. */
const EN_CHINO =
  /(转交|转给|反馈给|提交给|上报|转达).{0,14}(团队|同事|客服|技术|工作人员)|(团队|同事|客服|工作人员).{0,6}(会|将).{0,6}(回复|联系)/;
/** Lo que depende de algo que la persona todavía no dijo («si quieres, le paso…», «dime y lo paso»). */
const CONDICIONAL =
  /\b(si (quieres|prefieres|deseas|gustas|te parece|sigue|vuelve|al |algo|no te|ya )|cuando quieras|dime y|avisame y|if (you|it)|let me know and)\b|如果/;
/** Cómo funciona un proceso («después de registrarte, el equipo te va a contactar»): solo informa. */
const PROCESO =
  /^(despues de|una vez|cuando|en cuanto|al (terminar|completar|enviar)|after|once|when)\b|\bsi (te )?(falta|hace falta|necesitas)\b/;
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
  const t = preparar(f);
  if (LE_TOCA_A_LA_PERSONA.test(t)) return null;
  const si = CONDICIONAL.exec(t);
  if (si) return HECHO.some((r) => r.test(t.slice(0, si.index))) ? 'hace' : null;
  if (CONDICIONAL.test(f)) return null;
  if (HACE.some((r) => r.test(t)) || EN_CHINO.test(f)) return 'hace';
  return !PROCESO.test(t) && YA_LO_TIENE.some((r) => r.test(t)) ? 'ya_lo_tiene' : null;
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
  if (!ACEPTA.test(t) || t.split(' ').length > 6) return false;
  if (/\b(no|pero|not|but|don t|ya|resolvi\w*|solucion\w*|arregl\w*|quedo)\b/.test(t)) return false;
  // «Ok gracias» se despide; «sí, gracias» acepta.
  return (
    !/\b(gracias|thanks|thank you)\b/.test(t) ||
    /^(si|sii+|sip|claro|dale|yes|yeah|yep|sure)\b/.test(t)
  );
};
