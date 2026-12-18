import type { Idioma } from '@tumbite/compartido';

/**
 * C-CONTADOR-EXACTO (17 dic 2026, orden de Richard): todo contador del menú y de la campana dice el
 * número EXACTO, con tres, cuatro o cinco cifras («140», «1.250», «12.500»), nunca «99+». Una sola pieza
 * para que ningún contador nuevo vuelva a cortar el número. En español el separador de miles es el punto;
 * en inglés, la coma.
 */
export function cantidadExacta(n: number, idioma: Idioma): string {
  const entero = Math.max(0, Math.trunc(Number.isFinite(n) ? n : 0));
  const digitos = String(entero);
  const sep = idioma === 'en' ? ',' : '.';
  let fuera = '';
  for (let i = 0; i < digitos.length; i++) {
    if (i > 0 && (digitos.length - i) % 3 === 0) fuera += sep;
    fuera += digitos.charAt(i);
  }
  return fuera;
}
