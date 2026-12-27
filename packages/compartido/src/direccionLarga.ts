/**
 * C-DIRECCION-LARGA (27 dic 2026) — todos los países. Una dirección pegada con todas sus referencias
 * («…, frente a la plaza, portón negro, tocar el timbre») se busca sin ellas. Medido en producción:
 * Google no encontró nada con las referencias dentro, y sí con la misma dirección sin ellas.
 */
const LETRAS_QUE_SE_BUSCAN = 120;
/**
 * Cómo empieza una referencia, que ayuda a llegar pero no es parte de la dirección. Solo formas que no
 * son una calle ni un lugar: «Diagonal 45» (Colombia), «Ring Road» y «Portón de Baruta» se quedan.
 */
const REFERENCIA =
  /^(frente|al lado|al frente|detr[aá]s|cerca|diagonal al?|a (una|media) cuadra|port[oó]n(?! del? )|rejas?|tocar|timbre|llamar|color|casa de|across|next to|behind|near|in front|opposite|ring the|knock|call (me|us|when|before)|leave (it|at|in|with|the))(?=\s|$)/i;

/** Un texto corto va tal cual. De uno largo salen las referencias y, si aún no cabe, lo del medio. */
export function textoParaBuscar(texto: string): string {
  if (texto.length <= LETRAS_QUE_SE_BUSCAN) return texto;
  const partes = texto
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
    // La primera parte se queda siempre: «Casa de la Cultura, El Vigía…» es un lugar.
    .filter((p, i) => i === 0 || !REFERENCIA.test(p));
  // La calle va al comienzo y la ciudad al final: se quita del medio hasta que quepa.
  while (partes.length > 2 && partes.join(', ').length > LETRAS_QUE_SE_BUSCAN)
    partes.splice(Math.floor(partes.length / 2), 1);
  // Un emoji ocupa dos lugares: si el corte lo parte, su mitad suelta se quita.
  return (partes.join(', ') || texto)
    .slice(0, LETRAS_QUE_SE_BUSCAN)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim();
}
