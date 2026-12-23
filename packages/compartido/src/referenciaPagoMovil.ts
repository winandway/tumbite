/**
 * C-REFERENCIA-OBLIGATORIA (23 dic 2026, Gerencia) — Venezuela. Todo pago móvil trae su número de
 * referencia, y los pagos de retiros hechos hasta hoy lo llevan. Cuando el Gerente paga un retiro por
 * pago móvil, el número es obligatorio: al menos 4 dígitos (se cuentan solo los dígitos; espacios,
 * puntos y guiones no suman). Puros ceros no valen: la referencia limpia, sin los ceros de delante,
 * quedaría vacía y se saltaría la comprobación de repetida (C-REFERENCIA-UNICA-RETIRO). El servidor y
 * el panel usan esta misma regla.
 */
export const DIGITOS_MINIMOS_REFERENCIA = 4;

export function referenciaPagoMovilCompleta(referencia: string): boolean {
  const digitos = referencia.match(/\d/g) ?? [];
  return digitos.length >= DIGITOS_MINIMOS_REFERENCIA && digitos.some((d) => d !== '0');
}

/** Los países donde el Gerente paga los retiros por pago móvil y la referencia es obligatoria. */
export function exigeReferenciaPagoMovil(pais: string): boolean {
  return pais === 'VE';
}
