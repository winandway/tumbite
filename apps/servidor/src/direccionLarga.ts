/**
 * C-DIRECCION-LARGA (27 dic 2026) — todos los países. Una dirección pegada con todas sus referencias
 * («…, frente a la plaza, portón negro, tocar el timbre») se busca por su calle y su ciudad. Medido en
 * producción: Google no encontró nada con las referencias dentro, y sí con la misma dirección sin ellas.
 */
const LETRAS_QUE_SE_BUSCAN = 120;
const PARTES_QUE_SE_BUSCAN = 3;
/** Cómo empieza una referencia, que ayuda a llegar pero no es parte de la dirección. */
const REFERENCIA =
  /^(frente|al lado|al frente|detras|detrás|cerca|diagonal|a una cuadra|a media cuadra|port[oó]n|rejas?|tocar|timbre|llamar|color|casa de|across|next to|behind|near|in front|opposite|gate|ring|knock|call|leave)(?=\s|$)/i;

/** Un texto corto va tal cual. Uno largo, sin referencias y solo con sus primeras partes. */
export function textoParaBuscar(texto: string): string {
  if (texto.length <= LETRAS_QUE_SE_BUSCAN) return texto;
  const partes = texto
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
    // La primera parte se queda siempre: «Casa de la Cultura, El Vigía…» es un lugar.
    .filter((p, i) => i === 0 || !REFERENCIA.test(p));
  const direccion = partes.slice(0, PARTES_QUE_SE_BUSCAN).join(', ') || texto;
  // Un emoji ocupa dos lugares: si el corte lo parte, su mitad suelta se quita.
  return direccion
    .slice(0, LETRAS_QUE_SE_BUSCAN)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim();
}
