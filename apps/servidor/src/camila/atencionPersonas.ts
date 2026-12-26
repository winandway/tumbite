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
export const soloPersonas = (p: { humano_hasta?: string | null } | null | undefined) =>
  (p?.humano_hasta ?? '') >= '9999';
/** Lo mismo en SQL, para el alias dado de `camila_personas`. */
export const soloPersonasSql = (alias: string) => `COALESCE(${alias}.humano_hasta, '') >= '9999'`;

/**
 * Las fichas de una persona: esta, la de su cuenta y la de su correo confirmado (una cuenta puede tener su
 * hilo de correo aparte), se haya empezado por donde se haya empezado.
 */
const SUS_FICHAS = `id = ?1 OR usuario_id = ?2
  OR correo = (SELECT u.correo_canonico FROM usuarios u WHERE u.id = ?2 AND u.correo_confirmado_en IS NOT NULL)
  OR usuario_id = (SELECT u.id FROM camila_personas f JOIN usuarios u ON u.correo_canonico = f.correo
                    WHERE f.id = ?1 AND u.correo_confirmado_en IS NOT NULL)`;

export async function marcarSoloPersonas(
  db: D1Database,
  p: { id: string; usuario_id: string | null },
) {
  await db
    .prepare(
      `UPDATE camila_personas SET humano_hasta = '${SIN_FIN}', humano_id = NULL, actualizado_en = datetime('now') WHERE ${SUS_FICHAS}`,
    )
    .bind(p.id, p.usuario_id ?? '')
    .run();
}

/** La quita el equipo, desde el panel. */
export async function quitarSoloPersonas(
  db: D1Database,
  p: { id: string; usuario_id: string | null },
) {
  await db
    .prepare(
      `UPDATE camila_personas SET humano_hasta = NULL, humano_id = NULL WHERE (${SUS_FICHAS}) AND ${soloPersonasSql('camila_personas')}`,
    )
    .bind(p.id, p.usuario_id ?? '')
    .run();
}

/** ¿La cuenta (o, sin cuenta, el correo) de un ticket pidió que solo la atiendan personas? */
export async function cuentaSoloPersonas(
  db: D1Database,
  usuarioId: string | null,
  correo: string | null,
) {
  return Boolean(
    await db
      .prepare(
        `SELECT 1 FROM camila_personas p WHERE (p.usuario_id = ?1 OR p.correo = ?2) AND ${soloPersonasSql('p')} LIMIT 1`,
      )
      .bind(usuarioId ?? '', correo ?? '')
      .first(),
  );
}

// ------------------------------------------------------------------ ¿lo está pidiendo?

const IA =
  /\b(ia|i a|ai|a i|inteligencia artificial|artificial intelligence|chatgpt|machine learning)\b/;
const SUYO =
  /\b(mis? (datos|informacion|mensajes?|conversacion(es)?|chats?|fotos?|documentos?|capturas?)|(los )?datos de mi cuenta|lo que (escribo|les escribo|te escribo|mando)|conmigo|my (personal )?(data|information|info|messages?|chats?|conversations?|photos?|documents?|screenshots?)|what i (write|send)|with me|on me)\b/;
const USAR =
  'us(?:e|en|es|ar|ando|o)|utilic(?:e|en|es)|utiliz(?:ar|ando)|proces(?:e|en|es|ar|ando)|analic(?:e|en|es)|analiz(?:ar|ando)|mand(?:e|en|es|ar|ando)|envi(?:e|en|es|ar|ando)|compart(?:a|an|as|ir|iendo)|pas(?:e|en|es|ar|ando)|le(?:a|an|as|er|yendo)|entren(?:e|en|es|ar|ando)';
const USE =
  'us(?:e|ed|ing)|process(?:ed|ing)?|send(?:ing)?|sent|shar(?:e|ed|ing)|feed(?:ing)?|analyz(?:e|ed|ing)|train(?:ed|ing)?|run(?:ning)?|read(?:ing)?|pass(?:ed|ing)?|put(?:ting)?';
/** Una orden de no hacerlo: «no usen…», «dejen de usar…», "don't use…", "stop using…". */
const ORDEN = new RegExp(
  `\\bno (?:me |se |lo |los |la |las |le |les )*(?:${USAR})\\b|\\b(?:dejen|deje|deja|paren|pare|eviten|evita) (?:de )?(?:${USAR})\\b|\\b(?:do not|don t|dont|stop|never|quit) (?:${USE})\\b`,
);
/** Una negativa suya: «no quiero que…», «no autorizo…», «me opongo…», "I don't want…", "I object…". */
const NEGATIVA =
  /\b(no (les |le |te )?(quiero|permito|autorizo|acepto|deseo|consiento|doy (mi |el |ningun )?(permiso|consentimiento))|prohibo|me opongo|me niego|(retiro|revoco) (mi|el) (permiso|consentimiento)|i (do not|don t|dont) (want|consent|agree|allow|authorize|give)|i (refuse|object|withdraw))\b/;
const ALGO_DE_USAR = new RegExp(`\\b(?:${USAR}|${USE}|en|in|into|to|con|with)\\b`);
/** "opt me out of AI": no necesita nombrar sus datos. */
const SALIR = /\bopt(ing)? (me )?out\b/;
/** Una pregunta sobre el tema no es el pedido. */
const PREGUNTA_SOBRE =
  /\b(que (pasa|pasaria|sucede) si|por que|what (happens|would happen) if|why)\b/;

/**
 * ¿La persona está pidiendo, con sus palabras, que no se usen sus datos con IA? Frase por frase, y tiene que
 * nombrar las tres cosas: la negativa, la IA y lo suyo. «¿Usan IA?», «quiero hablar con una persona» o «no
 * quiero que me conteste un robot» no lo son: eso pide una persona, no que se deje de usar la IA.
 */
export function pideSinIa(texto: string): boolean {
  const frases = texto
    .split(/[.!?¡¿\n;]+/)
    .map(normalizar)
    .filter(Boolean);
  const nombraIa = frases.some((f) => IA.test(f));
  return (
    nombraIa &&
    frases.some((f) => {
      if (PREGUNTA_SOBRE.test(f)) return false;
      if (ORDEN.test(f) && SUYO.test(f)) return true;
      if (!IA.test(f)) return false;
      return SALIR.test(f) || (NEGATIVA.test(f) && SUYO.test(f) && ALGO_DE_USAR.test(f));
    })
  );
}
