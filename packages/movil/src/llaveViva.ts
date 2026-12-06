/**
 * C-TOQUE-CON-LLAVE-VIVA (6 dic 2026, vista previa de fase-camioneta) — todos los países. La llave de la
 * sesión que lee la API en el MOMENTO de cada petición, no la que había cuando se creó la API.
 *
 * Qué pasaba: un toque hecho mientras la sesión todavía cargaba (guardar en favoritos, C-TOQUE-MIENTRAS-
 * CARGA) se guarda y se hace apenas llega la cuenta. Esa acción guardada tenía la API de antes de la
 * sesión, con la llave vacía: el PUT salía SIN llave, el servidor respondía 401 «Tu sesión terminó» y el
 * favorito no se guardaba (el recorrido de Comida se colgaba 15 minutos esperándolo). Pasa a cualquiera
 * con la red lenta.
 *
 * Ahora todas las API que crea la sesión leen esta llave viva: una acción guardada manda la de ahora.
 */
export function llaveViva() {
  let actual: string | null = null;
  return {
    poner(token: string | null) {
      actual = token;
    },
    leer: () => actual,
  };
}
