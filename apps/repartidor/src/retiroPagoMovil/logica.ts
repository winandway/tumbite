import { cedulaValida, telefonoPagoMovilValido } from '../cobros/logica';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026): la regla de la pantalla «Retirar a mi banco» cuando el retiro lo
 * paga el Gerente de Zona por pago móvil. El servidor valida igual; esto solo avisa antes de mandar.
 */
export type BorradorRetiro = { monto: string; banco: string; cedula: string; telefono: string };
export const BORRADOR_RETIRO: BorradorRetiro = { monto: '', banco: '', cedula: '', telefono: '' };
export type FalloRetiro = 'banco' | 'cedula' | 'telefono' | 'monto';

/** «30», «30,50» o «30.50» → 3000 / 3050. null si no es un monto. */
export function centavosDe(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  const [entero = '', decimales = '', ...resto] = limpio.split('.');
  if (resto.length || !/^\d{1,6}$/.test(entero) || !/^\d{0,2}$/.test(decimales)) return null;
  if (limpio.endsWith('.')) return null;
  return Math.round(Number(limpio) * 100);
}

export function falloRetiro(
  v: BorradorRetiro,
  pais: string,
  minimo: number,
  maximo: number,
): FalloRetiro | null {
  if (v.banco.trim().length < (pais === 'VE' ? 4 : 2)) return 'banco';
  if (!cedulaValida(v.cedula)) return 'cedula';
  if (
    pais === 'VE' ? !telefonoPagoMovilValido(v.telefono) : v.telefono.replace(/\D/g, '').length < 7
  )
    return 'telefono';
  const m = centavosDe(v.monto);
  if (m == null || m < minimo || m > maximo) return 'monto';
  return null;
}
