/**
 * C-CAMILA-FORMATO (1 dic 2026, Richard por Gerencia: «nada de párrafos pegados… preguntas UNA POR UNA»)
 * — todos los países. La forma de TODA respuesta de Camila por chat (web, app, WhatsApp y SMS; el correo
 * no pasa por aquí):
 * - una idea por renglón: cada frase de un párrafo va en su propio renglón (un renglón corto de hasta
 *   dos frases, como «¡Hola! ¿En qué te puedo ayudar?», queda junto: no es un párrafo pegado);
 * - un renglón en blanco entre bloques (los párrafos de antes);
 * - las listas (con viñeta o numeradas) quedan tal cual, un punto por renglón;
 * - UNA sola pregunta por mensaje: si hay varias, queda la primera y las demás se quitan (Camila espera
 *   la respuesta y sigue con la próxima en el siguiente mensaje);
 * - los enlaces nunca se parten.
 * Ficha: docs/investigaciones-rea/2026-12-01-camila-formulario-whatsapp.md
 */

/** Un punto de lista: «- », «• », «* », «1. » o «1) ». */
const LISTA = /^\s*(?:[-•*]|\d{1,2}[.)])\s+/;
/** Corte entre frases: tras «.», «!», «?» o «…», con espacio y una frase que empieza en mayúscula. */
const ENTRE_FRASES = /(?<=[.!?…])\s+(?=[¿¡"«(]?[A-ZÁÉÍÓÚÑÜ0-9])/;
/** Un renglón de hasta este largo (y dos frases como mucho) no se parte. */
export const CORTO = 90;
/** Una frase que pregunta (termina en «?» o abre con «¿»). */
const esPregunta = (f: string) => /\?\s*["»)]?\s*$/.test(f.trim()) || /^\s*¿/.test(f);

export function formatoDeChat(texto: string): string {
  const limpio = String(texto ?? '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!limpio) return limpio;
  let preguntas = 0;
  const bloques = limpio
    .split(/\n\s*\n/)
    .map((bloque) => {
      const renglones: string[] = [];
      for (const renglon of bloque.split('\n')) {
        const r = renglon.trim();
        if (!r) continue;
        // Las listas no se tocan (una opción puede terminar en «?» y no es otra pregunta de Camila).
        if (LISTA.test(r)) {
          renglones.push(r);
          continue;
        }
        const frases = r
          .split(ENTRE_FRASES)
          .map((f) => f.trim())
          .filter(Boolean)
          .filter((f) => !esPregunta(f) || ++preguntas <= 1);
        if (!frases.length) continue;
        // Corto (hasta dos frases y CORTO caracteres): queda en su renglón tal cual.
        const junto = frases.join(' ');
        if (frases.length <= 2 && junto.length <= CORTO) renglones.push(junto);
        else renglones.push(...frases);
      }
      return renglones.join('\n');
    })
    .filter(Boolean);
  return bloques.join('\n\n');
}

/** Lo que el modelo lee sobre cómo escribir en un chat (lo mismo que hace `formatoDeChat`). */
export const COMO_ESCRIBE_EN_CHAT = `- Escribe para leer en un celular: una idea por renglón y un renglón en blanco entre bloques. Nada de párrafos pegados.
- Si hay varias cosas, en lista: una por renglón, con «•» o con números si son pasos.
- Haz UNA sola pregunta por mensaje, al final. Espera la respuesta y, en el siguiente mensaje, sigue con la próxima. Nunca hagas varias preguntas juntas.
- Breve y cálida, en el idioma de la persona.`;
