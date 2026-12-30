import {
  type Cerca,
  type CotizacionViaje,
  type Idioma,
  type ServicioCerca,
  cercaDe,
  nombreFormaPago,
  otroServicioCerca,
  pagaEnMano,
} from '@tumbite/compartido';
import { decisionDePago } from '../viajes/decisionPago';

/** «¿A dónde vas?» desde la portada: Moto, salvo que solo haya Carro (o que solo haya carros libres). */
export function servicioParaIr(
  datos: Cerca | null,
  abiertos: readonly ServicioCerca[],
): ServicioCerca {
  const primero = abiertos[0] ?? 'moto';
  if (!datos) return primero;
  return abiertos.find((s) => cercaDe(datos, s).cuantos > 0) ?? primero;
}

/**
 * Pantalla 4: del servicio elegido no hay nadie libre y del otro sí (y se sabe su precio). Se deja
 * elegido el otro UNA vez, a la vista; tocar la fila apagada lo vuelve a poner y ahí se queda. Nunca si
 * la persona ya eligió a mano (`elegido`) o si pide a un conductor en particular (`conConductor`).
 */
export function pasarAlOtro(p: {
  servicio: ServicioCerca;
  datos: Cerca | null;
  precioDelOtro: boolean;
  elegido: boolean;
  conConductor: boolean;
}): ServicioCerca | null {
  if (!p.datos || !p.precioDelOtro || p.elegido || p.conConductor) return null;
  const otro = otroServicioCerca(p.servicio);
  const hay = cercaDe(p.datos, otro);
  return cercaDe(p.datos, p.servicio).cuantos === 0 && hay.abierto && hay.cuantos > 0 ? otro : null;
}

/** Lo que paga por esa cotización: con el regalo ya restado si se paga en mano (como en el precio). */
export function aPagar(c: CotizacionViaje, metodo: string): number {
  const conTarjeta = metodo === 'tarjeta' && (c.metodosPago ?? ['tarjeta']).includes('tarjeta');
  return c.regalo && !conTarjeta ? pagaEnMano(c.total, c.regalo) : c.total;
}

/** La forma de pago que se usaría, en palabras: «Pago Móvil», «Saldo Divoox» o «Saldo Divoox + Efectivo». */
export function formaDePagoVigente(
  c: CotizacionViaje,
  elegido: { metodo: string; usarSaldo: boolean },
  idioma: Idioma,
): string {
  const d = decisionDePago(c, { ...elegido, reserva: false });
  const saldo = idioma === 'en' ? 'Divoox Balance' : 'Saldo Divoox';
  if (d.conSaldo && d.resto === 0) return saldo;
  const metodo = d.metodoValido ? elegido.metodo : (c.metodosPago?.[0] ?? 'efectivo');
  const nombre = nombreFormaPago(metodo, idioma);
  return d.conSaldo ? `${saldo} + ${nombre}` : nombre;
}
