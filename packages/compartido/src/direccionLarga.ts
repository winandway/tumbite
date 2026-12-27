/**
 * C-DIRECCION-LARGA (27 dic 2026) — todos los países. Una dirección pegada con todas sus referencias
 * («…, frente a la plaza, portón negro, tocar el timbre») se busca sin ellas. Medido en producción:
 * Google no encontró nada con las referencias dentro, y sí con la misma dirección sin ellas. Al elegir
 * una sugerencia, las referencias vuelven a la dirección: al conductor le sirven para llegar.
 */
const LETRAS_QUE_SE_BUSCAN = 120;
/** Lo que acepta el servidor al guardar la dirección de un pedido o de un viaje. */
const LETRAS_DE_UNA_DIRECCION = 200;
/**
 * Cómo empieza una referencia, que ayuda a llegar pero no es parte de la dirección. Solo formas que no
 * son una calle ni un lugar: «Diagonal 45», «Ring Road», «Frente Norte», «Portón de Baruta» y «Casa de
 * Campo» se quedan.
 */
const REFERENCIA =
  /^(frente al?|al lado|al frente|detr[aá]s del?|cerca del?|diagonal al?|a (una|media) cuadra|port[oó]n (de (hierro|madera|metal|dos|color)|negro|blanco|gris|azul|verde|rojo|marr[oó]n|el[eé]ctrico|grande)|rejas?|tocar|timbre|llamar|color|casa (de (rejas?|color|dos|tres|esquina)|blanca|azul|verde|roja|amarilla)|across from|next to|behind the|near the|in front of|opposite the|gate code|ring the|knock|call (me|us|when|before)|leave (it|at|in|with|the))(?=\s|$)/i;

const partesDe = (texto: string) =>
  texto
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean);
/** La primera parte nunca es una referencia: «Casa de la Cultura, El Vigía…» es un lugar. */
const esReferencia = (p: string, i: number) => i > 0 && REFERENCIA.test(p);

/** Un texto corto va tal cual. De uno largo salen las referencias y, si aún no cabe, lo del medio. */
export function textoParaBuscar(texto: string): string {
  if (texto.length <= LETRAS_QUE_SE_BUSCAN) return texto;
  const partes = partesDe(texto).filter((p, i) => !esReferencia(p, i));
  // La calle va al comienzo; la ciudad, el estado y el país, al final: se quita entre los dos.
  while (partes.length > 2 && partes.join(', ').length > LETRAS_QUE_SE_BUSCAN)
    partes.splice(Math.max(1, partes.length - 4), 1);
  // Un emoji ocupa dos lugares: si el corte lo parte, su mitad suelta se quita.
  return (partes.join(', ') || texto)
    .slice(0, LETRAS_QUE_SE_BUSCAN)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim();
}

/** La dirección elegida con las referencias que la persona escribió, enteras y mientras quepan. */
export function conSusReferencias(direccion: string, escrito: string): string {
  let r = direccion;
  for (const p of partesDe(escrito).filter(esReferencia))
    if (`${r}, ${p}`.length <= LETRAS_DE_UNA_DIRECCION) r = `${r}, ${p}`;
  return r;
}
