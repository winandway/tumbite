/**
 * C-RECARGA-MONTO-RECIBIDO (24 dic 2026, caso real de Valencia) — todo país con pago móvil. El
 * conductor pide una recarga de saldo y transfiere un monto distinto (casi siempre redondo). Lo que se
 * acredita es lo que LLEGÓ al banco del Gerente, a la tasa que quedó fijada al pedir. Una sola pieza
 * para el servidor y los paneles: lo que la pantalla enseña es lo que se acredita.
 */

/** De fábrica, hasta el doble de lo pedido (en puntos base). Se cambia por país en Control de dinero. */
export const RECARGA_RECIBIDA_MAX_PB = 20_000;

/**
 * Céntimos de la moneda local → centavos de dólar, hacia ABAJO y con enteros: el mayor monto cuyo
 * `equivalenteLocal` no pasa de lo recibido. Dividir a secas quitaría un centavo al que pagó exacto
 * (2,00 dólares se piden como Bs 1.897,93, que entre 948,9664 da 1,9999).
 */
export function dolaresDeLocal(centimosLocal: number, tasa: number): number {
  const t = Number.isFinite(tasa) ? BigInt(Math.round(tasa * 1e8)) : 0n;
  if (!Number.isSafeInteger(centimosLocal) || centimosLocal < 0 || t <= 0n)
    throw new Error('dolaresDeLocal: monto o tasa inválidos');
  return Number(((BigInt(centimosLocal) * 2n + 1n) * 100_000_000n - 1n) / (t * 2n));
}

/** El saldo (centavos de dólar) por lo recibido, en la moneda en que pagó. null si falta la tasa. */
export function acreditadoPorRecibido(
  r: { pagadoEn: 'USD' | 'VES'; tasa: number | null },
  recibido: number,
): number | null {
  if (r.pagadoEn === 'USD') return recibido;
  return r.tasa && r.tasa > 0 ? dolaresDeLocal(recibido, r.tasa) : null;
}

/** Lo más que se puede confirmar para lo pedido (misma moneda y unidad que `pedido`). */
export const recibidoMaximo = (pedido: number, maxPb = RECARGA_RECIBIDA_MAX_PB) =>
  Math.floor((pedido * maxPb) / 10_000);

/**
 * El monto como lo muestra el banco («2.000,00», «2,000.00», «2000», «2.000») → céntimos. El último
 * separador con una o dos cifras detrás son los decimales; los demás tienen que separar miles.
 */
export function montoDeBanco(texto: string): number | null {
  const s = texto
    .trim()
    .replace(/^(bs\.?|\$|usd|ves)\s*/i, '')
    .replace(/\s/g, '');
  const m = /^([\d.,]*\d)[.,](\d{1,2})$/.exec(s);
  const entero = m?.[1] ?? s;
  const decimales = m?.[2] ?? '';
  const grupos = entero.split(/[.,]/);
  const [primero = '', ...resto] = grupos;
  const separadores = new Set(entero.replace(/\d/g, ''));
  const valido = resto.length
    ? separadores.size === 1 &&
      /^\d{1,3}$/.test(primero) &&
      resto.every((g) => /^\d{3}$/.test(g)) &&
      !(m && separadores.has(s.charAt(entero.length)))
    : /^\d{1,10}$/.test(primero);
  if (!valido) return null;
  const total = Number(grupos.join('')) * 100 + Number(decimales.padEnd(2, '0'));
  return Number.isSafeInteger(total) ? total : null;
}
