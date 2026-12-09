/**
 * Candado C-INGLES-PRINCIPAL: una página en inglés no puede traer frases en español.
 *
 * C-INGLES-NOMBRES-PROPIOS (9 dic 2026) — todos los países. Los artículos («el», «la», «los», «las»,
 * «del») solo cuentan en minúscula: en mayúscula son parte de un nombre propio que no se traduce
 * («Las Mercedes (La Victoria)», una zona de Maracay que vino de producción y dejó la web sin
 * compilar). Las demás palabras cuentan igual que antes, en mayúscula o en minúscula.
 */
const ARTICULOS = /\b(el|la|los|las|del)\b/g;
const PALABRAS =
  /\b(para|con|tus|que|una|por|pedido|pedidos|restaurante|repartidor|comida|está|más|también|aquí|nuestro|nuestra)\b/gi;

/** Las líneas de texto de `html` que parecen español (dos palabras o más de la lista). */
export function lineasEnEspanol(html) {
  const halladas = [];
  for (const trozo of html.replace(/<[^>]+>/g, '\n').split('\n')) {
    const t = trozo.trim();
    const n = (t.match(ARTICULOS) ?? []).length + (t.match(PALABRAS) ?? []).length;
    if (t.length > 3 && n >= 2) halladas.push(t);
  }
  return halladas;
}
