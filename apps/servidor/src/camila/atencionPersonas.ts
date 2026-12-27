import { correoCanonico } from '@tumbite/compartido';
import { MARCADAS_SQL, fichasSql } from '../consultaRevision';
import { normalizar } from './conocimiento';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (decisión de control, 26 dic 2026) — todos los países. Quien POR SU CUENTA pide
 * «no usen mis datos con IA» queda atendido por personas: se abre su caso con número y, desde ese mensaje,
 * nada suyo sale al proveedor desde el soporte. No es un permiso: no se pregunta, no se ofrece y no tiene
 * casilla. Dura hasta que el equipo la quita desde el panel.
 *
 * Se guarda donde ya se guarda «lo atiende una persona» (`camila_personas.humano_hasta`), sin fecha de fin:
 * todo lo que ya respeta esa columna (la retoma, la segunda revisión, el silencio de Camila) la respeta.
 */
export const SIN_FIN = '9999-12-31 23:59:59';
/** Lo que responde una puerta con llave cuando alguien quiere escribirle a esa persona desde ahí (409). */
export const AVISO_SOLO_PERSONAS =
  'Esta persona pidió ser atendida por el equipo: desde aquí no se le contesta. Una persona del equipo le responde en el panel.';
/** El motivo de su caso en la bandeja. Camila no lo cierra ni lo retoma. */
export const MOTIVO_SOLO_PERSONAS = 'solo_personas';
export const soloPersonas = (p: { humano_hasta?: string | null } | null | undefined) =>
  (p?.humano_hasta ?? '') >= '9999';
/** Lo mismo en SQL, para el alias dado de `camila_personas`. */
export const soloPersonasSql = (alias: string) => `COALESCE(${alias}.humano_hasta, '') >= '9999'`;

/** Con qué se reconoce a la persona. El correo de un caso sin cuenta entra igual que el de un correo. */
type Quien = { id?: string; usuario_id: string | null; correo?: string | null };
/** Todas las fichas de cada persona (`fichasSql`), a partir de una lista JSON en ?1. */
const FICHAS = `WITH ${fichasSql(
  "SELECT key, json_extract(value, '$.p'), json_extract(value, '$.u'), json_extract(value, '$.c') FROM json_each(?1)",
)}`;
const lista = (quienes: Quien[]) =>
  JSON.stringify(
    quienes.map((p) => ({
      p: p.id ?? '',
      u: p.usuario_id ?? '',
      c: p.correo ? correoCanonico(p.correo) : '',
    })),
  );

export async function marcarSoloPersonas(db: D1Database, p: Quien) {
  await db
    .prepare(
      `UPDATE camila_personas SET humano_hasta = '${SIN_FIN}', humano_id = NULL, actualizado_en = datetime('now') WHERE id IN (${FICHAS} SELECT id FROM fichas)`,
    )
    .bind(lista([p]))
    .run();
}

/**
 * La quita el equipo, desde el panel: de todas las fichas de la persona y también de la del navegador donde lo
 * pidió sin sesión (`humano_id` dice a qué cuenta pasó). En el mismo paso se cierra el caso de su pedido.
 */
export async function quitarSoloPersonas(
  db: D1Database,
  p: Quien & { humano_id?: string | null },
  porQuien: string,
) {
  const suyas = `${FICHAS} SELECT id FROM fichas UNION SELECT v.id FROM camila_personas v
     WHERE v.visitante_hash IS NOT NULL AND ${soloPersonasSql('v')} AND v.humano_id IN (SELECT id FROM cuentas)`;
  const quien = lista([{ ...p, usuario_id: p.usuario_id ?? p.humano_id ?? null }]);
  await db.batch([
    db
      .prepare(
        `UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ?2
          WHERE estado = 'abierto' AND motivo = '${MOTIVO_SOLO_PERSONAS}' AND persona_id IN (${suyas})`,
      )
      .bind(quien, porQuien),
    db
      .prepare(
        `UPDATE camila_personas SET humano_hasta = NULL, humano_id = NULL WHERE ${soloPersonasSql('camila_personas')} AND id IN (${suyas})`,
      )
      .bind(quien),
  ]);
}

/**
 * Lo que se le puede dar a una lectura automática (una IA, un guion, una puerta con llave): sin nada de quien
 * pidió que no se usen sus datos con IA, con cualquiera de sus cuentas o su correo. Una sola lectura.
 */
export async function apartarSoloPersonas<T>(
  db: D1Database,
  filas: T[],
  quien: (fila: T) => Quien,
): Promise<T[]> {
  if (!filas.length) return filas;
  const { results } = await db
    .prepare(`${FICHAS} ${MARCADAS_SQL}`)
    .bind(lista(filas.map(quien)))
    .all<{ i: number }>();
  const fuera = new Set(results.map((r) => Number(r.i)));
  return filas.filter((_, i) => !fuera.has(i));
}

/**
 * ¿Esta persona pidió que solo la atiendan personas, con esta cuenta, con otra suya o por correo? Se mira en
 * cada mensaje: la marca vale también en la ficha o la cuenta que nació después de pedirlo. Solo lee.
 */
export const pidioSoloPersonas = async (db: D1Database, p: Quien) =>
  !(await apartarSoloPersonas(db, [p], (x) => x)).length;
/** Lo mismo para un ticket: por su cuenta y por su correo (también escrito de otra forma: a.b@ y ab@). */
export const cuentaSoloPersonas = (
  db: D1Database,
  usuarioId: string | null,
  correo: string | null,
) => pidioSoloPersonas(db, { usuario_id: usuarioId, correo });

/**
 * Lo pidió en el chat de la web sin sesión y después entró con su cuenta: la marca pasa a la cuenta, UNA vez. En
 * la ficha del navegador queda anotado a qué cuenta pasó (`humano_id`): si el equipo la quita, no vuelve sola.
 */
export async function pasarMarcaDeVisita(db: D1Database, huella: string, cuenta: Quien) {
  const paso = await db
    .prepare(
      `UPDATE camila_personas SET humano_id = ?2 WHERE visitante_hash = ?1 AND usuario_id IS NULL
          AND humano_hasta >= '9999' AND humano_id IS NOT ?2 RETURNING id`,
    )
    .bind(huella, cuenta.usuario_id)
    .first();
  if (paso) await marcarSoloPersonas(db, cuenta);
  return Boolean(paso);
}

// ------------------------------------------------------------------ ¿lo está pidiendo?

const IA_ES =
  '(?:ia|i a|ai|a i|inteligencia artificial|artificial intelligence|chatgpt|machine learning)';
const IA = new RegExp(`\\b${IA_ES}\\b`);
const LO_SUYO =
  '(?:mis? (?:propi[oa]s? )?(?:datos|informacion|mensajes?|conversacion(?:es)?|chats?|fotos?|documentos?|capturas?|cuenta|cosas)|(?:los )?datos de mi cuenta|lo que (?:les |te )?(?:escribo|mando|digo)|conmigo|my (?:personal |own )?(?:data|information|info|messages?|chats?|conversations?|photos?|documents?|screenshots?|account|stuff)|what i (?:write|send|say)|with me|on me)';
const SUYO = new RegExp(`\\b${LO_SUYO}\\b`);
const USAR =
  'us(?:e|en|es|ar|ando)|utilic(?:e|en|es)|utiliz(?:ar|ando)|proces(?:e|en|es|ar|ando)|analic(?:e|en|es)|analiz(?:ar|ando)|mand(?:e|en|es|ar|ando)|envi(?:e|en|es|ar|ando)|compart(?:a|an|as|ir|iendo)|pas(?:e|en|es|ar|ando)|le(?:a|an|as|er|yendo)|entren(?:e|en|es|ar|ando)|met(?:a|an|as|er|iendo)|pong(?:a|an|as)|poner|sub(?:a|an|as|ir|iendo)|entreg(?:ue|uen|ues|ar)|d(?:e|en|es|ar|ando)|dej(?:e|en|es)|permit(?:a|an|as|ir)|guard(?:e|en|es|ar)|trat(?:e|en|es|ar)|toqu(?:e|en|es)|revis(?:e|en|es|ar)|ve(?:a|an|as)';
const USE =
  'us(?:e|ed|ing)|process(?:ed|ing)?|send(?:ing)?|sent|shar(?:e|ed|ing)|feed(?:ing)?|analyz(?:e|ed|ing)|train(?:ed|ing)?|run(?:ning)?|read(?:ing)?|pass(?:ed|ing)?|put(?:ting)?|let(?:ting)?|allow(?:ing)?|giv(?:e|ing)|upload(?:ing)?|stor(?:e|ing)|expos(?:e|ing)|submit(?:ting)?|touch(?:ing)?|look(?:ing)?|see(?:ing)?';
/** Voz pasiva: «no sean usados por IA», "must not be processed by AI". «No pueden ser leídas» es una queja. */
const HECHO =
  '(?:usad|utilizad|procesad|analizad|tratad|compartid|enviad|mandad|pasad|leid|entregad|guardad|entrenad|metid|subid|dad|revisad|vist|expuest|puest|manejad)[oa]s?';
const DONE =
  '(?:used|processed|sent|shared|analyzed|read|given|passed|fed|put|uploaded|stored|exposed|submitted|treated|handled|seen|reviewed|trained)';
/** Una orden de no hacerlo: «no usen…», «dejen de usar…», "don't use…", "stop using…" ("I don't use…", no). */
const UNA_ORDEN = `\\b(?:no|nunca|jamas) (?:me |se |lo |los |la |las |le |les )*(?:${USAR})\\b|\\b(?:dejen|deje|deja|paren|pare|eviten|evita) (?:de )?(?:${USAR})\\b|(?<!\\b(?:i|we|they|you) )\\b(?:do not|don t|dont|didn t|stop|never|quit|to not|not to|avoid) (?:${USE})\\b|\\b(?:rather|prefer)(?: that)? you (?:do not|don t|did not|didn t|not) (?:${USE})\\b|\\b(?:no|nunca|jamas) (?:sea|sean|deben? ser|deberian? ser|vayan? a ser) ${HECHO}\\b|\\b(?:must|should|may|shall|to)(?: not| never|n t) be ${DONE}\\b|\\b(?:not|never) (?:to )?be ${DONE}(?= (?:by|with|to|in|into|for) )(?<!\\b(?:can|could|will|would) (?:not|never) be ${DONE})`;
const ORDEN = new RegExp(UNA_ORDEN);
/** Una negativa suya: «no quiero que…», «no autorizo…», «me opongo…», "I don't want…", "I object…". */
const NEGATIVA =
  /\b(no (les |le |te )?(quiero|permito|autorizo|acepto|deseo|consiento|apruebo|doy (mi |el |ningun )?(permiso|consentimiento|autorizacion)|di (mi |el |ningun )?(permiso|consentimiento|autorizacion)|he dado (mi |el |ningun )?(permiso|consentimiento|autorizacion)|estoy de acuerdo)|prohibo|prefiero que no|me opongo|me niego|i (do not|don t|dont|did not|didn t|never) (want|consent|agree|allow|authorize|give|gave)|i (refuse|object)|i m not (ok|okay|comfortable|fine)|i am not (ok|okay|comfortable|fine))\b/;
/** La negativa cerrada («no autorizo la IA», "I do not consent to AI") no necesita nombrar sus datos. */
const NEGATIVA_CERRADA =
  /\b(no (les |le |te )?(permito|autorizo|consiento|doy (mi |el |ningun )?(permiso|consentimiento|autorizacion))|prohibo|me opongo|i (do not|don t|dont) (consent|authorize|give (you )?(my )?(permission|consent))|i object)\b/;
/** Retirar el permiso: «retiro mi permiso para la IA», "I withdraw my consent for AI". */
const RETIRO =
  /\b((retiro|revoco|quito|cancelo|anulo|retirar|revocar|quitar|cancelar|retiren|quiten|cancelen) (mi|el|ese) (permiso|consentimiento|autorizacion)|(withdraw|revoke|cancel|remove|withdrawing|revoking) my (permission|consent|authorization))\b/;
const ALGO_DE_USAR = new RegExp(
  `\\b(?:${USAR}|${USE}|${HECHO}|${DONE}|vaya|vayan|ir|llegue|lleguen|terminen|caigan|tenga|tengan|acceda|go|going|goes|have|having|access|near|en|in|into|to|con|with|sin)\\b`,
);
const DE_LA_IA = `(?:(?:la|una|su|sus|esa|the|your|any|an) )?(?:sistema de |base de )?${IA_ES}`;
/** Sacarlos de ahí: «borren mis datos de la IA», «mis datos, fuera de la IA», "keep my data out of AI". */
const FUERA_DE_LA_IA = new RegExp(
  `\\b(?:borr(?:e|en|es|ar)|elimin(?:e|en|es|ar)|saqu(?:e|en|es)|sacar|quit(?:e|en|es|ar)|retir(?:e|en|es|ar)|remuev(?:a|an|as)|delete|remove|erase|take|pull|get|wipe) ${LO_SUYO} (?:de|from|out of|off) ${DE_LA_IA}\\b|\\b${LO_SUYO} (?:\\w+ )?(?:fuera de|lejos de|out of|away from|off) ${DE_LA_IA}\\b`,
);
/** «Nada de IA con mis datos», "no AI on my messages". */
const NADA_DE_IA = new RegExp(
  `\\b(?:nada de|sin|ninguna|cero|no) (?:usar )?${IA_ES} (?:con|en|para|sobre|with|on|for|in|near) ${LO_SUYO}\\b`,
);
/** «Que la IA no lea mis mensajes», "AI must not read my messages". «La IA no lee mis fotos» es una queja. */
const LA_IA_NO = new RegExp(
  `\\b${IA_ES} (?:no (?:me |se |le |los |las )*(?:${USAR})|(?:should|must|may|can|shall)(?: not| never|n t)?(?<=not|never|n t) (?:${USE}))\\b`,
);
/** «No usen IA», "don't use AI": la orden es sobre la IA misma. */
const NO_USEN_IA = new RegExp(
  `(?:${UNA_ORDEN}) (?:(?:la|su|esa|the|your|any) )?${IA_ES}(?! para (?:hablar|contestar|responder))\\b`,
);
/** «Con IA no usen mis datos»: la IA va delante, pegada a la orden. */
const iaDelante = (antes: string) =>
  /^(con|en|para|with|in) /.test(antes) && IA.test(antes) && antes.trim().split(' ').length <= 4;
/** «…No usen mis datos con eso»: lo de la frase anterior. */
const CON_ESO = /\b(con|para|en|a|with|for|in|to) (eso|esa|ese|esto|ella|that|it|this)\b/;
/** "opt me out of AI": no necesita nombrar sus datos. */
const SALIR = /\bopt(ing)? (me )?out\b/;
/** Quiere una persona, no que se deje de usar la IA: «no quiero hablar con una IA». */
const QUIERE_PERSONA =
  /\b(hablar|hable|chatear|contest\w*|respond\w*|atiend\w*|atender|talk\w*|speak\w*|chat with|chatting|answer\w*)\b/;
/** Una pregunta sobre el tema no es el pedido. */
const PREGUNTA_SOBRE =
  /\b(que (pasa|pasaria|sucede) si|por que|what (happens|would happen) if|why)\b/;
/** Un trozo tras una coma que sigue la idea del anterior: «no usen mis datos, ni mis fotos, con IA». */
const SIGUE = /^(ni|o|con|en|para|a|por|nor|or|with|in|into|to|for|by|and|y)\b/;

/**
 * C-CAMILA-ANDROID-SIN-PERMISO: las frases que propone `AVISO_DEL_NO` y las que dicen lo mismo valen sin nombrar la
 * IA, con cualquier cosa delante. Detrás, solo el final de la oración: «no usen mis datos viejos» habla de otra
 * cosa. Ante la duda se respeta el pedido.
 */
const FRASE_DEL_AVISO =
  /(?:^| )no (?:quiero que )?(?:me )?(?:usen|use|uses|utilicen|utilice|utilices)(?: mas)? mis datos(?: mas)?(?: \||$)/;
const FRASE_DEL_AVISO_EN =
  /(?:^| )(?:(?:dont|don t|do not|never) use|(?:dont|don t|do not) want (?:you|them) to use|stop using) my data(?: \||$)/;
/** Lo que la persona cuenta de sí misma no es un pedido: “I don’t use my data, I use wifi”. */
const HABLA_DE_SI =
  /(?:^| )(?:(?:i|we|they) (?:dont|don t|do not|never) use|(?:i|we|they|how to|want to) stop using) my data(?= |$)/g;
/** Cortesía y énfasis: no cambian lo que pide. */
const RELLENO =
  / (?:por ?favor|porfa|please|muchas gracias|gracias|thanks|thank you|para nada|nunca mas|nunca|jamas|any ?more|at all|ever)(?= |$)/g;
/**
 * Minúsculas, sin acentos ni apóstrofos; cada signo o salto de línea queda como « | »: ahí acaba la oración. Sin el
 * relleno, para que lo que quede tras la frase sea su complemento.
 */
const conCortes = (texto: string) =>
  texto
    .normalize('NFC')
    .toLowerCase()
    // «No usé mis datos» cuenta algo que pasó: se aparta antes de quitar los acentos, que lo igualan a «no use».
    // «No usés» sí es un pedido: solo se aparta la palabra que acaba en «é».
    .replace(/(us|utilic)é(?![a-z])/g, '$1aba')
    .replace(/['’‘`´ʼ]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' | ')
    .replace(/ +/g, ' ')
    .trim()
    .replace(RELLENO, '');

/** Las ideas de un mensaje: por frase y, dentro de ella, por coma, para no juntar lo que no va junto. */
function ideas(texto: string) {
  const salida: string[] = [];
  for (const frase of texto.replace(/[’‘]/g, "'").split(/[.!?¡¿\n;:]+/)) {
    let primera = true;
    for (const trozo of frase.split(/,|\bpero\b|\bbut\b/i).map(normalizar)) {
      if (!trozo) continue;
      if (!primera && SIGUE.test(trozo)) salida.push(`${salida.pop()} ${trozo}`);
      else salida.push(trozo);
      primera = false;
    }
  }
  return salida;
}

/**
 * ¿La persona está pidiendo, con sus palabras, que no se usen sus datos con IA? Idea por idea: la negativa tiene
 * que ser sobre el uso de sus datos o sobre la IA, y las dos cosas ir juntas. «¿Usan IA?», «quiero hablar con una
 * persona» o «no quiero que me conteste un robot» no lo son: eso pide una persona, no que se deje de usar la IA.
 */
export function pideSinIa(texto: string): boolean {
  const dicho = conCortes(texto);
  if (FRASE_DEL_AVISO.test(dicho) || FRASE_DEL_AVISO_EN.test(dicho.replace(HABLA_DE_SI, '')))
    return true;
  const dichas = ideas(texto);
  return dichas.some((entera, i) => {
    if (PREGUNTA_SOBRE.test(entera)) return false;
    const orden = ORDEN.exec(entera);
    if (!IA.test(entera))
      return Boolean(
        orden && SUYO.test(entera) && CON_ESO.test(entera) && i > 0 && IA.test(dichas[i - 1]!),
      );
    if (SALIR.test(entera) || RETIRO.test(entera) || FUERA_DE_LA_IA.test(entera)) return true;
    if (NADA_DE_IA.test(entera) || NO_USEN_IA.test(entera)) return true;
    const suyo = SUYO.test(entera);
    if (suyo && LA_IA_NO.test(entera)) return true;
    // La IA después de la orden («no usen mis datos con IA»), o pegada delante («con IA no usen mis datos»).
    if (
      orden &&
      suyo &&
      (IA.test(entera.slice(orden.index + orden[0].length)) ||
        iaDelante(entera.slice(0, orden.index)))
    )
      return true;
    if (NEGATIVA.test(entera) && suyo && ALGO_DE_USAR.test(entera)) return true;
    return NEGATIVA_CERRADA.test(entera) && !QUIERE_PERSONA.test(entera);
  });
}
