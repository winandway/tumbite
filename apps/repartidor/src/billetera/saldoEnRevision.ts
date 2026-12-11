import { type Idioma, formatearMonto } from '@tumbite/compartido';

/**
 * C-REGALO-EN-REVISION-VISIBLE (9 dic 2026, Richard) — todos los países con Saldo Divoox. Lo que el
 * pasajero pagó con su Saldo Divoox y el equipo está revisando, dicho al conductor en el detalle de la
 * carrera y en Ganancias: cuánto, por qué y que le avisamos. Antes no lo veía en ningún lado y creía
 * que la carrera «no aparecía». El motivo ya llega en sus palabras desde el servidor, en los dos idiomas.
 */
export type SaldoEnRevision = {
  monto: number;
  moneda: string;
  detalle: { es: string; en: string };
};

export function textoSaldoEnRevision(s: SaldoEnRevision, idioma: Idioma): string {
  const monto = formatearMonto(s.monto, s.moneda || 'USD', idioma);
  if (idioma === 'en') {
    const motivo = s.detalle.en || 'the trip did not look complete';
    return `${monto} of Divoox Balance from this trip is under review: ${motivo}. We’ll let you know when it’s approved.`;
  }
  const motivo = s.detalle.es || 'el viaje no parece completo';
  return `${monto} del Saldo Divoox de esta carrera está en revisión: ${motivo}. Te avisamos al aprobarlo.`;
}
