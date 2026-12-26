import { esChino } from './idioma';
import type { IdiomaCamila } from './identidad';
import { abrirCaso, type Contexto } from './herramientas';
import { casosDeLaPersona, textoDeCasos } from './fallos';
import { esRespuestaAutomatica } from './frecuentes';

/**
 * C-CAMILA-REPORTA-CON-CASO (26 dic 2026, Richard: «Acepto» a «¿Construyo que siempre abra un caso de
 * verdad, para que nadie quede sin respuesta?») — todos los países, todos los canales.
 *
 * La auditoría del 26 dic encontró que Camila le dijo cuatro veces a un conductor «lo reporto al equipo
 * técnico» sin abrir nada (cuatro personas y quince mensajes en la semana). Desde aquí, ninguna respuesta
 * que diga que reporta, pasa o escala algo al equipo (o que una persona del equipo va a responder) sale
 * sin un caso abierto en ese mismo paso y sin su número. Si el caso no se pudo abrir, la promesa se quita.
 *
 * Es un guardián sobre el texto FINAL, venga del modelo, de las reglas, del reporte conversado o de una
 * traducción. No llama al modelo ni manda nada al proveedor.
 */

/** «Lo reporto», «ya le pasé tu caso», «una persona del equipo te responde»… en primera persona o como hecho. */
const A_QUIEN =
  '(?:equipo|area|departamento|soporte|tecnic[oa]s?|persona|companer[oa]s?|supervisor[a]?|encargad[oa]s?|agente|gerente|operaciones)';
const PROMESAS: RegExp[] = [
  // Reportar, en primera persona o como cosa hecha.
  // «¿Quieres que lo reporte?» es una pregunta, no una promesa (sin tildes, «reporte» y «reporté» se ven igual).
  /(?<!\bque )\b(?:lo|la|los|las|te lo|se lo) report(?:o|e|are|amos|aremos)\b/,
  /\b(?:voy|vamos) a report(?:ar|arlo|arla|arles?)\b/,
  /\b(?:ya |lo |la )?(?:he|hemos) reportado\b/,
  // «Reporte» a secas es también el sustantivo («tu reporte»): solo cuenta con «ya» o con su objeto.
  /\bya (?:lo |la |los |las )?report(?:e|amos)\b|\breportare\b/,
  /\bqued(?:a|o|ara) (?:reportad|escalad)[oa]\b/,
  // «Tu cuenta quedó registrada» no es una promesa: «registrado» y «anotado» solo cuentan con su caso.
  /\b(?:reporte|caso)\b[^.!?\n]{0,30}\bqued(?:a|o|ara) (?:registrad|anotad)[oa]\b/,
  // Pasar, escalar, derivar o avisar a alguien del equipo.
  new RegExp(
    `\\b(?:lo|la|los|las|le|les|te lo|se lo)? ?(?:paso|pase|pasare|pasamos|escalo|escale|escalare|escalamos|derivo|derive|derivare|remito|remiti|remitire|traslado|traslade|trasladare|notifico|notifique|notificare|aviso|avise|avisare|informo|informe|informare|comunico|comunique|comunicare|envio|envie|enviare|mando|mande|mandare)\\b[^.!?\\n]{0,60}\\b(?:a|al|a la|a los|con|con el|con la)\\b[^.!?\\n]{0,20}\\b${A_QUIEN}\\b`,
  ),
  /\b(?:ya )?(?:le|les) pase\b/,
  /\b(?:voy|vamos) a (?:pasar|escalar|derivar|remitir|trasladar|notificar|avisar|informar)\b[^.!?\n]{0,40}\b(?:equipo|soporte|tecnic[oa]s?|persona)\b/,
  /\b(?:he|hemos) (?:pasado|escalado|derivado|remitido|trasladado|notificado|avisado|informado)\b/,
  /\b(?:abri|abro|abrire|abrimos|levante|levanto|cree|creo|genere|genero) (?:un|tu|el) (?:caso|reporte|ticket)\b/,
  // Una persona del equipo le va a responder.
  new RegExp(
    `\\b(?:alguien|una persona|un agente|un companero|una companera|el equipo|nuestro equipo)\\b[^.!?\\n]{0,40}\\b(?:te|le|les)\\b[^.!?\\n]{0,12}\\b(?:respond|escrib|contact|atend|llam|ayud)[a-z]*`,
  ),
  // Formas que el modelo usa en vez de la frase de siempre (revisión del 26 dic).
  /(?:^\s*|\b(?:ya|ahora|ahora mismo|entonces|enseguida|listo|claro|entiendo|perfecto) )reporto (?:el|la|tu|este|esta|esto)\b/,
  /\best(?:oy|are) (?:reportando|escalando)\b/,
  /\best(?:oy|are) (?:pasando|enviando|derivando|remitiendo)\b[^.!?\n]{0,40}\b(?:equipo|soporte|tecnic[oa]s?|persona|agente)\b/,
  /\bdejame (?:reportar|escalar)/,
  /\b(?:he|hemos) (?:creado|abierto|levantado|generado) (?:un|tu|el) (?:caso|reporte|ticket)\b/,
  new RegExp(`\\b(?:he|hemos) (?:enviado|mandado|comunicado)\\b[^.!?\\n]{0,40}\\b${A_QUIEN}\\b`),
  // «Tu solicitud fue enviada» o «tu mensaje fue enviado al conductor» no prometen: tiene que ir al equipo.
  /\b(?:tu|su|el) (?:reporte|caso|mensaje|solicitud|problema) (?:ya )?(?:fue|ha sido|quedo|queda) (?:enviad|pasad|remitid|trasladad)[oa] (?:al?|a nuestro|a la|con el|con)\b[^.!?\n]{0,15}\b(?:equipo|soporte|area|tecnic[oa]s?)\b/,
  /\b(?:tu|su|el) (?:caso|problema) (?:ya )?(?:fue|ha sido|quedo|queda) (?:reportad|escalad)[oa]\b/,
  /\bya (?:esta|quedo) (?:reportad|escalad)[oa]\b/,
  /\b(?:voy|vamos) a (?:escalar|derivar|reportar)\b/,
  /\bte (?:contactaremos|escribiremos|responderemos|llamaremos|atenderemos)\b/,
  /\bte (?:voy|vamos) a (?:comunicar|pasar|poner|transferir) con\b/,
  // Inglés.
  /\bi(?: am| m) (?:reporting|escalating|forwarding|passing)\b/,
  /\b(?:has|have) been (?:sent|passed|reported|escalated|forwarded) to (?:the|our) (?:team|support)\b/,
  /\bwe(?: ll| will) (?:contact|reach out|get back|reply|write|call)\b/,
  /\bi(?: ?ll| will| am going to| m going to) (?:report|escalate|forward|flag|pass|notify|let (?:the|our) team)\b/,
  /\bi(?: ve| have)? (?:reported|escalated|forwarded|flagged|notified)\b/,
  /\bi(?: ve| have)? passed\b/,
  /\b(?:it is|it s|it has been|this is|this has been) (?:reported|escalated|forwarded|flagged)\b/,
  /\bi(?: ve| have)? opened a (?:case|report|ticket)\b/,
  /\b(?:someone|a person|an agent|the team|our team)\b[^.!?\n]{0,40}\bwill\b[^.!?\n]{0,12}\b(?:reply|write|contact|get back|reach out|help|call)\b/,
];
/**
 * «El equipo lo va a revisar»: promesa de que alguien mira SU problema. No cuenta cuando la frase habla de
 * la revisión de papeles del registro («el equipo va a revisar tus documentos antes de activarte»).
 */
const REVISA: RegExp[] = [
  /\b(?:lo|la) (?:revisa|ve|atiende|vera|revisara|atendera) (?:una persona|alguien|el equipo|nuestro equipo)\b/,
  /\b(?:el equipo|nuestro equipo|soporte)\b[^.!?\n]{0,25}\b(?:(?:va|van) a (?:revisar|ver|atender|contactar|escribir|responder|llamar|ayudar)|revisaran?|atenderan?|contactaran?|responderan?|escribiran?)\b/,
  /\bvamos a revisar (?:tu|el|este) (?:caso|problema|reporte)\b/,
  /\bsera revisad[oa] por\b/,
  /\b(?:a person|someone)\b[^.!?\n]{0,30}\bwill review\b/,
  /\b(?:our|the) team is (?:reviewing|looking into|checking)\b/,
];
const PAPELES =
  /\b(?:documentos?|papeles|verificacion|licencia|cedula|registro|documents?|verification|license)\b/;
/** Lo condicionado todavía no es promesa: «cuando tu zona abra te escribiremos», «después de registrarte…». */
const CONDICION =
  /\b(?:si|cuando|despues de|antes de|una vez que|apenas|en cuanto|if|when|after|before|once|as soon as)\b/;
/**
 * «Te va a escribir por aquí»: promesa cuando habla del equipo; no cuando habla del conductor, del
 * cliente o del comercio de un viaje o un pedido («tu conductor te va a llamar»).
 */
const DE_ALGUIEN: RegExp[] = [
  /\bte (?:va|van) a (?:escribir|contactar|responder|llamar|atender)\b/,
  /\bthey will (?:write|reply|contact|call|get back|reach out)\b/,
];
const OTRA_PERSONA =
  /\b(?:conductor[a]?|conductores|repartidor[a]?|pasajer[oa]|cliente|restaurante|comercio|tienda|vendedor[a]?|driver|rider|courier|customer|passenger|store|restaurant)\b/;
/** Una negación pegada a la promesa («no lo reporto», «no abrí el reporte») o dentro de ella («nunca te contactará»). */
const NIEGA_ANTES =
  /\b(?:no|nunca|jamas|tampoco|ni|not|never|cannot|won t|didn t|don t|did not|do not|will not)\s+$/;
const NIEGA_DENTRO = /\b(?:no|nunca|jamas|tampoco|never|not)\b/;
function prometeLaFrase(frase: string): boolean {
  // Una pregunta («¿te lo reporto?») no promete nada.
  if (/\?\s*$/.test(frase)) return false;
  const f = frase.replace(/[.!?]+\s*$/, '');
  if (OFRECE.test(f)) return false;
  const lista = [
    ...PROMESAS,
    ...(OTRA_PERSONA.test(f) ? [] : DE_ALGUIEN),
    ...(PAPELES.test(f) ? [] : REVISA),
  ];
  return lista.some((r) => {
    const m = r.exec(f);
    if (!m) return false;
    const antes = f.slice(0, m.index);
    return !NIEGA_ANTES.test(antes) && !CONDICION.test(antes) && !NIEGA_DENTRO.test(m[0]);
  });
}

/** En chino: 已上报, 我会转交给团队, 团队会联系您… */
const PROMESA_ZH =
  /已(?:经)?(?:上报|反馈|转交|报告|提交|转给)|我(?:会|将|已)(?:上报|反馈|转交|报告|转给)|(?:团队|同事|专员|客服人员)[^。！？\n]{0,12}(?:会|将)[^。！？\n]{0,6}(?:联系|回复|处理|跟进)/;

const plano = (t: string) =>
  t
    // «Sí, lo reporto» es una promesa; «si…, lo reporto» es una condición. Sin tildes se verían igual.
    .replace(/(?<![\p{L}])[sS][íÍ](?![\p{L}])/gu, 'claro')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^\p{L}\p{N}.!?\n\s]/gu, ' ')
    .replace(/[^\S\n]+/g, ' ');

/**
 * Un ofrecimiento que depende de que la persona lo pida («si prefieres hablar con alguien del equipo,
 * escribe… y te paso con ellos») todavía no es una promesa: no se hizo nada ni se dijo que se hizo.
 * Lo mismo «si algo te está fallando, cuéntame qué pasó y lo reporto»: primero tiene que contarlo.
 */
const OFRECE =
  /\b(?:si (?:quieres|prefieres|deseas|gustas|lo necesitas|necesitas|lo prefieres|algo)|if (?:you (?:want|prefer|would rather|would like|d rather|d like|need)|something|anything)|(?:cuentame|dime|tell me)\b[^.!?\n]{0,60}\b(?:y|and) )\b/;

/** ¿Este texto promete reportar, pasar o escalar algo al equipo, o que una persona va a responder? */
export function prometeReportar(texto: string): boolean {
  if (PROMESA_ZH.test(texto)) return true;
  // Frase por frase: el ofrecimiento de una frase no tapa la promesa de otra.
  return (plano(texto).match(/[^.!?\n]+[.!?]*/g) ?? []).some(prometeLaFrase);
}

/** El número que se le da a la persona: «S-» y las seis primeras letras de la llave del caso. */
export const numeroDeCaso = (id: string) =>
  `S-${id
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 6)
    .toUpperCase()}`;
/** Un número de caso de soporte (S-…) o de un fallo reportado (F-…) ya escrito en el texto. */
const TRAE_NUMERO = /(?<![A-Za-z0-9])[SF]-[A-Z0-9]{5,6}(?![A-Za-z0-9])/;
const NUMEROS = /(?<![A-Za-z0-9])[SF]-[A-Z0-9]{5,6}(?![A-Za-z0-9])/g;
export const traeNumero = (texto: string) => TRAE_NUMERO.test(texto);

const RENGLON = {
  es: (n: string) => `Tu número de caso es ${n}.`,
  en: (n: string) => `Your case number is ${n}.`,
  zh: (n: string) => `您的案件编号是 ${n}。`,
} as const;
const RENGLON_NUMERO =
  /\n*(?:Tu número de caso es|Your case number is|您的案件编号是) S-[A-Z0-9]{6}[.。]\s*$/;
/** El mismo texto sin su renglón del número (para comparar con los textos fijos). */
export const sinNumeroDeCaso = (texto: string) => texto.replace(RENGLON_NUMERO, '');

export function conNumeroDeCaso(texto: string, numero: string, idioma: IdiomaCamila): string {
  const hacer = esChino(texto) ? RENGLON.zh : idioma === 'en' ? RENGLON.en : RENGLON.es;
  const renglon = hacer(numero);
  return `${texto.trimEnd()}\n\n${renglon}`;
}

/** Lo que se dice cuando había una promesa y el caso no se pudo abrir: la verdad, sin prometer. */
export const NO_SE_PUDO_PASAR = {
  es: 'No pude dejar tu caso anotado para el equipo en este momento. Escríbeme de nuevo en unos minutos, por favor.',
  en: 'I could not leave your case noted for the team right now. Please write to me again in a few minutes.',
  zh: '我现在无法为团队记录您的问题。请过几分钟再给我发消息。',
} as const;

/** Quita del texto las frases que cumplen la condición, sin tocar el resto. */
function quitarFrases(texto: string, fuera: (frase: string) => boolean): string {
  const renglones = texto.split('\n').flatMap((renglon) => {
    if (!renglon.trim()) return [''];
    const quedan = renglon
      .split(/(?<=[.!?])(?<!^\s*\d{1,2}\.)\s+(?=[A-ZÁÉÍÓÚÑ¿¡])|(?<=[。！？])/)
      .filter((f) => !fuera(f));
    return quedan.length
      ? [quedan.reduce((a, f) => (!a ? f : /[。！？]$/.test(a) ? a + f : `${a} ${f}`), '')]
      : [];
  });
  return renglones
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Quita las frases que prometen. Si no queda nada, devuelve ''. */
export function quitarPromesa(texto: string): string {
  const queda = quitarFrases(texto, prometeReportar);
  // Un texto que era sobre todo la promesa (los textos fijos de «ya le pasé tu caso…») no se deja a
  // medias: lo que sobra («para que lo revisen más rápido») depende de la promesa que se quitó.
  return queda.length * 2 < texto.trim().length ? '' : queda;
}

export type ResultadoPromesa = {
  respuesta: string;
  /** El número que se le dio, si la respuesta salió con su caso. */
  numero: string | null;
  /** La respuesta prometía y no se pudo cumplir: la promesa se quitó. */
  quitada: boolean;
};

/**
 * El guardián. `dicho` es lo que la persona escribió (queda como resumen del caso).
 *
 * - Sin promesa, o con un número ya escrito (el cierre de un reporte de fallo trae el suyo): no toca nada.
 * - Con promesa: se asegura de que haya un caso abierto con ESTE problema a la vista del equipo y agrega
 *   el número. Un caso que Camila podía cerrar sola («no supo») pasa a ser de reporte: lo cierra el equipo.
 * - Si quien escribe es una respuesta automática, o el caso no se pudo abrir: la promesa se quita.
 */
export async function reportarConCaso(
  c: Contexto,
  respuesta: string,
  dicho: string,
  op: { apagado?: boolean } = {},
): Promise<ResultadoPromesa> {
  if (op.apagado || !respuesta) return { respuesta, numero: null, quitada: false };
  // Un número ya escrito solo vale si es de esta persona y su caso sigue abierto (el cierre de un reporte
  // de fallo trae el suyo). Uno inventado por el modelo, o el de un caso cerrado que repite del hilo, no
  // sale: se quita la frase entera que lo trae, haya promesa o no.
  let numerosBuenos = false;
  try {
    const escritos = [...new Set(respuesta.match(NUMEROS) ?? [])];
    if (escritos.length) {
      const suyos = await numerosVigentes(c.db, c.persona.id);
      const falsos = escritos.filter((n) => !suyos.has(n));
      numerosBuenos = !falsos.length;
      if (falsos.length) {
        const prometia = prometeReportar(respuesta);
        const limpia = quitarFrases(respuesta, (f) => falsos.some((n) => f.includes(n)));
        if (!prometia)
          return {
            respuesta: limpia || (await estadoDeSusCasos(c.db, c.persona.id, c.idioma)),
            numero: null,
            quitada: false,
          };
        // Prometía y la promesa iba en la frase del número falso: la promesa sigue en pie, con su caso.
        respuesta = prometeReportar(limpia)
          ? limpia
          : `${limpia}${limpia ? ' ' : ''}${c.idioma === 'en' ? 'I reported it to the team.' : 'Ya lo reporté al equipo.'}`;
      }
    }
  } catch (e) {
    console.error('camila: no se pudo comprobar el número de caso escrito en una respuesta', e);
    return {
      respuesta: quitarFrases(respuesta, (f) => traeNumero(f)),
      numero: null,
      quitada: true,
    };
  }
  const igual = { respuesta, numero: null, quitada: false };
  if (!prometeReportar(respuesta) || numerosBuenos) return igual;
  const sinPromesa = (): ResultadoPromesa => ({
    respuesta: quitarPromesa(respuesta),
    numero: null,
    quitada: true,
  });
  // El código ya abrió (o encontró) el caso en este turno con su propio motivo: ese motivo se respeta.
  const delCodigo = Boolean(c.abrioCaso);
  // A una máquina no se le abre caso (el mismo detector del aviso de WhatsApp y de la retoma). Si el
  // código ya abrió el caso, la promesa es verdad y se queda.
  if (!delCodigo && esRespuestaAutomatica(dicho)) return sinPromesa();
  try {
    const linea = dicho.replace(/\s+/g, ' ').trim().slice(0, 160);
    const abierto = () =>
      c.db
        .prepare(
          "SELECT id, resumen, motivo, creado_en >= datetime('now', '-2 minutes') AS reciente FROM camila_casos WHERE persona_id = ? AND estado = 'abierto' ORDER BY creado_en DESC, motivo = 'solo_personas' DESC LIMIT 1",
        )
        .bind(c.persona.id)
        .first<{ id: string; resumen: string; motivo: string; reciente: number }>();
    let caso = await abierto();
    if (!caso) {
      await abrirCaso(c, linea || respuesta, 'reporte');
      caso = await abierto();
    } else {
      // Ya había un caso: este problema tiene que quedar a la vista del equipo.
      // El que el código acaba de abrir en este turno ya lleva su propio resumen: no se toca.
      const deEsteTurno = delCodigo && Number(caso.reciente) === 1;
      const falta = !deEsteTurno && Boolean(linea) && !caso.resumen.includes(linea);
      // La promesa del modelo sobre un caso viejo de los que Camila cierra sola lo vuelve de reporte. El
      // que el código abrió en este turno («no supo», «sin permiso») conserva su motivo y sus reglas de
      // cierre y de retoma (C-CAMILA-RETOMA, C-CAMILA-CIERRE-TRAS-EQUIPO).
      const cierraSola =
        !delCodigo && (caso.motivo === 'no_supo' || caso.motivo === 'sin_permiso_ia');
      if (falta || cierraSola)
        await c.db
          .prepare('UPDATE camila_casos SET resumen = ?, motivo = ? WHERE id = ?')
          .bind(
            // Si no cabe, se recorta lo viejo: lo nuevo es lo que el equipo todavía no vio.
            falta
              ? `${caso.resumen.slice(0, Math.max(0, 600 - linea.length - 3))} · ${linea}`
              : caso.resumen,
            cierraSola ? 'reporte' : caso.motivo,
            caso.id,
          )
          .run();
      c.abrioCaso = true;
    }
    if (!caso) return sinPromesa();
    const numero = numeroDeCaso(caso.id);
    return { respuesta: conNumeroDeCaso(respuesta, numero, c.idioma), numero, quitada: false };
  } catch (e) {
    // Nunca en silencio: queda en el registro, y a la persona no se le promete lo que no se hizo.
    console.error('camila: no se pudo abrir el caso de una promesa de reporte', e);
    return sinPromesa();
  }
}

/** Los números que esta persona puede tener escritos de verdad: sus casos abiertos y sus fallos reportados. */
async function numerosVigentes(db: D1Database, personaId: string) {
  const [casos, fallos] = await Promise.all([
    db
      .prepare("SELECT id FROM camila_casos WHERE persona_id = ? AND estado = 'abierto' LIMIT 20")
      .bind(personaId)
      .all<{ id: string }>(),
    db
      .prepare(
        'SELECT f.codigo FROM camila_reportes_fallo r JOIN camila_fallos f ON f.id = r.fallo_id WHERE r.persona_id = ? LIMIT 20',
      )
      .bind(personaId)
      .all<{ codigo: string }>(),
  ]);
  return new Set([
    ...casos.results.map((k) => numeroDeCaso(k.id)),
    ...fallos.results.map((f) => f.codigo),
  ]);
}

/**
 * En SQL, ¿a este caso (alias `k`) Camila le dio su número a la persona? El número sale de la llave, así
 * que no hace falta columna: se busca en lo que ella le escribió.
 */
export const NUMERO_ENTREGADO_SQL = `EXISTS (SELECT 1 FROM camila_mensajes n WHERE n.persona_id = k.persona_id
  AND n.autor = 'camila' AND n.creado_en >= k.creado_en AND instr(n.texto, 'S-' || upper(substr(k.id, 1, 6))) > 0)`;

// ------------------------------------------------------------------ «¿cómo va mi caso?»

export type CasoConNumero = { numero: string; abierto: boolean };

/**
 * Los últimos casos de la persona cuyo número Camila le dio (de cualquier motivo: reporte, dinero,
 * molestia, pidió una persona). Una lectura.
 */
export async function casosConNumero(db: D1Database, personaId: string) {
  const { results } = await db
    .prepare(
      `SELECT k.id, k.estado FROM camila_casos k WHERE k.persona_id = ? AND ${NUMERO_ENTREGADO_SQL}
        ORDER BY k.creado_en DESC, k.id DESC LIMIT 3`,
    )
    .bind(personaId)
    .all<{ id: string; estado: string }>();
  return results.map<CasoConNumero>((k) => ({
    numero: numeroDeCaso(k.id),
    abierto: k.estado === 'abierto',
  }));
}

/** El número y en qué va, sin inventar avances ni plazos. */
export function textoDeCasosConNumero(casos: CasoConNumero[], i: IdiomaCamila) {
  const en = i === 'en';
  return casos
    .map((k) =>
      k.abierto
        ? en
          ? `Case ${k.numero}: it is open and the team has it. We will answer you here.`
          : `Caso ${k.numero}: está abierto y lo tiene el equipo. Te respondemos por aquí.`
        : en
          ? `Case ${k.numero}: it is already closed.`
          : `Caso ${k.numero}: ya está cerrado.`,
    )
    .join('\n');
}

/** «¿Cómo va mi caso?», sin IA: los casos con número y los reportes de fallo, juntos. Dos lecturas. */
export async function estadoDeSusCasos(db: D1Database, personaId: string, i: IdiomaCamila) {
  const [fallos, conNumero] = await Promise.all([
    casosDeLaPersona(db, personaId),
    casosConNumero(db, personaId),
  ]);
  if (!conNumero.length) return textoDeCasos(fallos, i);
  return [
    textoDeCasosConNumero(conNumero, i),
    ...(fallos.length ? [textoDeCasos(fallos, i)] : []),
  ].join('\n');
}
