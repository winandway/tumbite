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
 * Pantalla 4: de lo elegido no hay nadie libre y del otro sí. El servicio NO cambia solo (quien pidió moto
 * sigue en moto): se ofrece aparte, con su precio. `precio` en «no»: el otro no hace
 * este trayecto.
 */
export function otroQueSiHay(p: {
  servicio: ServicioCerca;
  datos: Cerca | null;
  precio: CotizacionViaje | 'no' | null;
}): ServicioCerca | null {
  if (!p.datos || p.precio === 'no') return null;
  const otro = otroServicioCerca(p.servicio);
  const hay = cercaDe(p.datos, otro);
  return cercaDe(p.datos, p.servicio).cuantos === 0 && hay.abierto && hay.cuantos > 0 ? otro : null;
}

/** El trayecto con que se guarda un precio: de ida y vuelta es otro precio. */
export const claveTrayecto = (p: {
  recogida: string;
  destino: string;
  paradas: string;
  idaVuelta: boolean;
}): string =>
  `${p.recogida}>${p.destino}|${p.paradas}|${p.idaVuelta ? 'ida y vuelta' : 'solo ida'}`;

/**
 * Qué se enseña mientras llega la respuesta. Con el interruptor apagado nada parpadea: el mapa solo se
 * queda puesto («moviendo») si el servidor ya respondió encendido en esta sesión; si solo se sabe que
 * la última vez lo estaba, se guarda el lugar vacío («cargando»); si no, la pantalla de siempre.
 */
export function mientrasLlega(p: {
  antes: 'encendido' | 'apagado' | null;
  encendidoLaUltimaVez: boolean;
}): 'moviendo' | 'cargando' | 'no' {
  if (p.antes === 'encendido') return 'moviendo';
  return p.antes == null && p.encendidoLaUltimaVez ? 'cargando' : 'no';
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
