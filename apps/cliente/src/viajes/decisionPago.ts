import {
  type CotizacionViaje,
  type Idioma,
  cuentaConSaldo,
  formatearFechaHora,
  formatearMonto,
  partesEnMano,
  rangoParteDividida,
  zonaDelNavegador,
} from '@tumbite/compartido';
import { SOLO_VIAJES } from '../variante';

/**
 * C-METODO-PAGO-PANTALLA y C-SALDO-CLIENTE (25 nov 2026): la decisión de la pantalla «Método de
 * pago», sin pantalla (la prueba la usa). La misma regla del servidor (`cuentaConSaldo`).
 */

/** ¿Este método se puede usar en este viaje? (sin dato del servidor: sí, como siempre). */
export const metodoDisponible = (cot: CotizacionViaje, m: string) =>
  new Map(Object.entries(cot.disponibles ?? {})).get(m) !== false;

/**
 * Lo que la pantalla decide con lo elegido: si el saldo se usa, cuánto, el resto en mano y qué se
 * manda al servidor. Pura (la prueba la usa) y la misma regla del servidor (`cuentaConSaldo`).
 */
export function decisionDePago(
  cot: CotizacionViaje,
  elegido: { metodo: string; usarSaldo: boolean; reserva: boolean },
) {
  const saldo = cot.saldoDivoox ?? null;
  const conSaldo = Boolean(saldo && saldo.disponible > 0 && elegido.usarSaldo && !elegido.reserva);
  const regalo = cot.regalo ?? null;
  const cuenta = cuentaConSaldo({
    total: cot.total,
    regalo: elegido.metodo === 'tarjeta' && !conSaldo ? null : regalo,
    saldoDisponible: saldo?.disponible ?? 0,
    usarSaldo: conSaldo,
  });
  const metodos = cot.metodosPago ?? ['efectivo', 'tarjeta'];
  const metodoValido =
    metodos.some((m) => m === elegido.metodo) && metodoDisponible(cot, elegido.metodo);
  return {
    conSaldo,
    ...cuenta,
    metodoValido,
    /** Falta elegir cómo pagar el resto (o lo elegido ya no se puede usar). */
    falta: cuenta.resto > 0 && !metodoValido,
    cuerpo: {
      metodoPago: cuenta.cubreTodo ? 'saldo' : elegido.metodo,
      ...(conSaldo ? { usarSaldo: true } : {}),
    },
  };
}

/**
 * C-SALDO-LOTES (26 nov 2026): la línea discreta de la tarjeta del Saldo Divoox cuando un regalo vence
 * pronto: «Incluye 3,00 $ de regalo que vence el 28 nov». Null si no hay nada por vencer pronto.
 */
export function lineaRegaloPorVencer(
  saldo: CotizacionViaje['saldoDivoox'],
  idioma: Idioma,
  zona: string = zonaDelNavegador(),
): string | null {
  const v = saldo?.vencePronto;
  if (!saldo || !v || v.monto <= 0) return null;
  const i = idioma === 'en' ? 'en' : 'es';
  const m = formatearMonto(v.monto, saldo.moneda, i);
  const f = formatearFechaHora(v.venceEn, {
    idioma: i,
    formato: i === 'en' ? '12' : '24',
    zona,
    estilo: 'fecha',
  });
  return i === 'en'
    ? `Includes ${m} ${SOLO_VIAJES ? 'ride credit' : 'gift'} that expires on ${f}`
    : `Incluye ${m} de ${SOLO_VIAJES ? 'crédito de viaje' : 'regalo'} que vence el ${f}`;
}

/** De qué está hecho el saldo, solo si hay regalo Y prepago: «Regalo 3,00 $ · Prepagado 2,00 $». */
export function lineaOrigenSaldo(
  saldo: CotizacionViaje['saldoDivoox'],
  idioma: Idioma,
): string | null {
  if (!saldo || !saldo.regalo || !saldo.prepago) return null;
  const i = idioma === 'en' ? 'en' : 'es';
  const m = (c: number) => formatearMonto(c, saldo.moneda, i);
  return i === 'en'
    ? `${SOLO_VIAJES ? 'Ride credit' : 'Gift'} ${m(saldo.regalo)} · Prepaid ${m(saldo.prepago)}`
    : `${SOLO_VIAJES ? 'Crédito de viaje' : 'Regalo'} ${m(saldo.regalo)} · Prepagado ${m(saldo.prepago)}`;
}

/**
 * C-PAGO-DIVIDIDO (30 nov 2026): dividir el resto entre Pago Móvil y efectivo. Solo se ofrece si el
 * país tiene los dos, los dos se pueden usar en este viaje y el resto alcanza para dividir (al menos
 * 1 $ de cada lado). La parte elegida se ajusta a lo permitido; sin elegir, la mitad redondeada a 1 $.
 * La misma regla del servidor (`rangoParteDividida` y `partesEnMano`).
 */
export function planDividir(cot: CotizacionViaje, resto: number, parteElegida: number | null) {
  const metodos = cot.metodosPago ?? [];
  const tiene = (m: string) => metodos.some((x) => x === m) && metodoDisponible(cot, m);
  const rango = rangoParteDividida(resto);
  if (!rango || !tiene('efectivo') || !tiene('pago_movil')) return null;
  const mitad = Math.max(rango.min, Math.min(rango.max, Math.round(resto / 2 / 100) * 100));
  const parte = Math.max(rango.min, Math.min(rango.max, parteElegida ?? mitad));
  const partes = partesEnMano({ enMano: resto, metodo: 'pago_movil', pagoMovilParte: parte });
  return { rango, parte, partes };
}

/**
 * C-PAGO-CLARO (6 dic 2026, emergencia de Richard): los clientes no sabían cómo pagar con su saldo. La
 * tarjeta del Saldo Divoox nunca va gris: dice cuánto tiene, cuánto le falta para este viaje y, si
 * tiene un regalo de bienvenida esperando, que confirme su celular.
 */
export function estadoSaldo(cot: CotizacionViaje, despuesDelRegalo: number, reserva: boolean) {
  const disponible = cot.saldoDivoox?.disponible ?? 0;
  return {
    disponible,
    /** Lo que le falta al saldo para pagar este viaje entero (0 si alcanza o es una reserva). */
    faltan: reserva ? 0 : Math.max(0, despuesDelRegalo - disponible),
    bienvenida: reserva ? null : (cot.saldoDivoox?.bienvenidaPorConfirmar ?? null),
  };
}

/**
 * C-PAGO-CLARO: por qué una forma de pago no se puede usar, en palabras claras. Nunca «Aún no
 * disponible». Hoy el servidor solo apaga las que se pagan al celular del conductor (Pago Móvil, Yape,
 * Plin) cuando no hay ningún conductor cerca que las reciba.
 */
export function razonNoDisponible(m: string, nombre: string, idioma: Idioma): string {
  const alCelular = m === 'pago_movil' || m === 'yape' || m === 'plin';
  if (idioma === 'en')
    return alCelular
      ? `No nearby drivers take ${nombre} right now. Pay in cash, or try again in a few minutes.`
      : `${nombre} can’t be used on this ride. Choose another way to pay.`;
  return alCelular
    ? `Ahora no hay conductores cerca que reciban ${nombre}. Paga en efectivo o vuelve a intentarlo en unos minutos.`
    : `${nombre} no se puede usar en este viaje. Elige otra forma de pago.`;
}
