import { SOLO_VIAJES } from './variante';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR — el NOMBRE comercial de la promoción vive SOLO aquí (Richard escogió
 * «El Aguinaldo Divoox» el 11 dic 2026). Cambiarlo aquí lo cambia en el servidor, el panel, Driver y
 * la app del cliente. «Aguinaldo» no se traduce. El título del conductor sigue siendo «Conductor
 * Fundador» (nunca «socio»).
 */
export const NOMBRE_PROMO_FUNDADOR = {
  es: 'El Aguinaldo Divoox',
  en: 'The Divoox Aguinaldo',
} as const;

/** El monto como lo dice la promoción: «2 dólares» / «2 dollars». */
export function montoPromoFundador(centavos: number, idioma: 'es' | 'en') {
  const n = centavos / 100;
  const cifra = Number.isInteger(n)
    ? String(n)
    : n.toFixed(2).replace('.', idioma === 'es' ? ',' : '.');
  if (idioma === 'en') return `${cifra} ${n === 1 ? 'dollar' : 'dollars'}`;
  return `${cifra} ${n === 1 ? 'dólar' : 'dólares'}`;
}

export const TEXTOS_PROMO_FUNDADOR = {
  es: {
    nombre: NOMBRE_PROMO_FUNDADOR.es,
    /** La tarjeta del cliente y la línea del precio. Nunca «saldo». */
    tarjeta: (monto: number) =>
      `${NOMBRE_PROMO_FUNDADOR.es} · tu primera carrera, hasta ${montoPromoFundador(monto, 'es')}`,
    deDiciembre: null as string | null,
    uso: 'Pide tu primera carrera en Moto o Carro y págala en efectivo o Pago Móvil: hasta ese monto no pagas nada. Si cuesta más, pagas solo la diferencia.',
    espera:
      'Tu primera carrera invitada te espera. Ahora no hay un Conductor Fundador libre cerca: puedes pedirla más tarde o viajar normal ahora. No la pierdes.',
    terminada: 'Promoción terminada',
    terminadaAyuda: 'Gracias por estar con Divoox desde el comienzo.',
  },
  en: {
    nombre: NOMBRE_PROMO_FUNDADOR.en,
    tarjeta: (monto: number) =>
      `${NOMBRE_PROMO_FUNDADOR.en} · your first ride, up to ${montoPromoFundador(monto, 'en')}`,
    deDiciembre: (SOLO_VIAJES ? null : 'A December gift from Divoox.') as string | null,
    uso: 'Request your first Moto or Car ride and pay in cash or mobile payment: up to that amount you pay nothing. If it costs more, you only pay the difference.',
    espera:
      'Your treated first ride is waiting for you. There’s no Founding Driver free nearby right now: you can request it later or ride as usual now. You won’t lose it.',
    terminada: 'Promotion ended',
    terminadaAyuda: 'Thank you for being with Divoox from the start.',
  },
};
