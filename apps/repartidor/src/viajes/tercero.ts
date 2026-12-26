import type { Idioma } from '@tumbite/compartido';

/**
 * C-VIAJE-TERCERO (6 dic 2026, borrador aprobado por Richard) — todos los países con Moto o Carro.
 * Lo que Driver dice cuando el viaje es para otra persona: a quién recoge, si ya está
 * pagado (no le cobra nada) o si cobra en efectivo a quien pidió, que estará en el punto.
 * Desde el 26 dic 2026 no lleva código; `pideCodigo` queda para los que ya iban con uno.
 */
export type TerceroOferta = { nombre: string; pagado: boolean; cobrarEfectivo: boolean };

export const TEXTOS_TERCERO = {
  es: {
    pasajero: (n: string) => `Pasajero: ${n} (viaje para otra persona)`,
    pagado: 'Pagado',
    cobrarEfectivo: (pide: string) =>
      pide
        ? `Cobrar en efectivo al subir. Paga ${pide}, que estará en el punto.`
        : 'Cobrar en efectivo al subir. Paga quien pidió, que estará en el punto.',
    recogerA: (n: string) => `Recoger a ${n}`,
    pedidoPor: (pide: string) =>
      pide ? `Viaje para otra persona · pedido por ${pide}` : 'Viaje para otra persona',
    pideCodigo: (n: string) => `Pídele a ${n} su código`,
    yaPagado: (n: string) => `Ya está pagado. No le cobres nada a ${n}.`,
    llamarA: (pide: string) => (pide ? `Llamar a ${pide}` : 'Llamar a quien pidió'),
    cobre: 'Cobré en efectivo',
    cobreAyuda: (pide: string) =>
      pide
        ? `Antes de empezar, cobra el viaje a ${pide} y marca aquí.`
        : 'Antes de empezar, cobra el viaje a quien pidió y marca aquí.',
    pagoMovilAntes: (n: string) => `Confirma que te llegó el pago móvil antes de que ${n} suba.`,
  },
  en: {
    pasajero: (n: string) => `Rider: ${n} (ride for someone else)`,
    pagado: 'Paid',
    cobrarEfectivo: (pide: string) =>
      pide
        ? `Collect cash at pickup. ${pide} pays and will be at the pickup point.`
        : 'Collect cash at pickup. The requester pays and will be at the pickup point.',
    recogerA: (n: string) => `Pick up ${n}`,
    pedidoPor: (pide: string) =>
      pide ? `Ride for someone else · requested by ${pide}` : 'Ride for someone else',
    pideCodigo: (n: string) => `Ask ${n} for their code`,
    yaPagado: (n: string) => `It’s already paid. Don’t charge ${n} anything.`,
    llamarA: (pide: string) => (pide ? `Call ${pide}` : 'Call the requester'),
    cobre: 'I collected cash',
    cobreAyuda: (pide: string) =>
      pide
        ? `Before starting, collect the fare from ${pide} and check this.`
        : 'Before starting, collect the fare from the requester and check this.',
    pagoMovilAntes: (n: string) => `Confirm the Pago Móvil arrived before ${n} gets in.`,
  },
} as const;

export const textosTercero = (idioma: Idioma) =>
  idioma === 'en' ? TEXTOS_TERCERO.en : TEXTOS_TERCERO.es;

/** La franja de la oferta: quién viaja y si ya está pagado o se cobra en efectivo a quien pidió. */
export function lineasOfertaTercero(
  t: TerceroOferta | null | undefined,
  idioma: Idioma,
  pide = '',
): { pasajero: string; pago: string; pagado: boolean } | null {
  if (!t) return null;
  const x = textosTercero(idioma);
  return {
    pasajero: x.pasajero(t.nombre),
    pago: t.cobrarEfectivo ? x.cobrarEfectivo(pide) : x.pagado,
    pagado: !t.cobrarEfectivo,
  };
}
