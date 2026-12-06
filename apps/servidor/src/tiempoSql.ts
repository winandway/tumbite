/**
 * C-TIEMPOS-EXACTOS (6 dic 2026, orden de Gerencia) — todos los países. La ÚNICA forma de contar
 * segundos o minutos entre dos fechas en SQL.
 *
 * Antes se usaba `CAST((julianday(b) - julianday(a)) * 86400 AS INTEGER)` (o `* 1440` para minutos).
 * La resta de julianday es de coma flotante: 120 segundos justos dan 119,9999… y el CAST los trunca a
 * 119 (o 2 minutos a 1). En producción, 12 de 19 esperas de viaje daban un segundo de menos y el
 * pánico que insiste perdía una vuelta (C-PANICO-RELOJ).
 *
 * Aquí la diferencia se redondea a milisegundos enteros (el error de coma flotante es de microsegundos)
 * y después se divide en enteros: se conserva el truncado de antes (59,9 s siguen siendo 59 s), sin el
 * error. `desde` y `hasta` son expresiones SQL (una columna, `'now'`, `COALESCE(...)`, un `?`).
 */
const milisegundos = (desde: string, hasta: string) =>
  `CAST(ROUND((julianday(${hasta}) - julianday(${desde})) * 86400000) AS INTEGER)`;

/** Segundos enteros de `desde` a `hasta` (negativos si `hasta` es antes), truncados hacia cero. */
export const segundosSql = (desde: string, hasta: string) =>
  `(${milisegundos(desde, hasta)} / 1000)`;

/** Minutos enteros de `desde` a `hasta`, truncados hacia cero. */
export const minutosSql = (desde: string, hasta: string) =>
  `(${milisegundos(desde, hasta)} / 60000)`;
