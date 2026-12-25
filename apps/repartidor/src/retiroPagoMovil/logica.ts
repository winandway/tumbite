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

/** Los tres datos del pago móvil, sin el monto: la misma regla al pedir y al corregir. */
export type DatosRetiro = Pick<BorradorRetiro, 'banco' | 'cedula' | 'telefono'>;
export function falloDatos(v: DatosRetiro, pais: string): Exclude<FalloRetiro, 'monto'> | null {
  if (v.banco.trim().length < (pais === 'VE' ? 4 : 2)) return 'banco';
  if (!cedulaValida(v.cedula)) return 'cedula';
  if (
    pais === 'VE' ? !telefonoPagoMovilValido(v.telefono) : v.telefono.replace(/\D/g, '').length < 7
  )
    return 'telefono';
  return null;
}

/** C-RETIRO-CORREGIR-DATOS: ¿cambió algo frente a lo que tiene el retiro? (sin eso no se guarda). */
export const cambioDatos = (v: DatosRetiro, actual: DatosRetiro) =>
  v.banco.trim() !== actual.banco ||
  v.cedula.trim() !== actual.cedula ||
  v.telefono.trim() !== actual.telefono;

/** La casilla que señaló el servidor, si es una de las tres. */
export const casillaDe = (campo: string | undefined) =>
  campo === 'banco' || campo === 'cedula' || campo === 'telefono' ? campo : null;

export function falloRetiro(
  v: BorradorRetiro,
  pais: string,
  minimo: number,
  maximo: number,
): FalloRetiro | null {
  const datos = falloDatos(v, pais);
  if (datos) return datos;
  const m = centavosDe(v.monto);
  if (m == null || m < minimo || m > maximo) return 'monto';
  return null;
}
