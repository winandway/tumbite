/**
 * C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6) — todos los países. Los motivos de una carga manual
 * de saldo al conductor son una LISTA FIJA de códigos: el fiado se decide por el código, nunca por un
 * texto libre. El nombre que ve la gente vive SOLO aquí (panel, recibo, PDF y avisos lo leen de esta
 * pieza): cambiar «Abono» por otra palabra es cambiar una línea.
 */
export const CLASES_CARGA = [
  'regalo_arranque',
  'pago_movil',
  'correccion',
  'abono',
  'fiado',
] as const;
export type ClaseCarga = (typeof CLASES_CARGA)[number];

/** Lo que puede decir un recibo: una carga con su motivo, o un movimiento de la deuda del fiado. */
export const MOTIVOS_RECIBO = [
  ...CLASES_CARGA,
  'otro',
  'paso_a_fiado',
  'pago_fiado',
  'anulacion_fiado',
  'anulacion_pago',
] as const;
export type MotivoRecibo = (typeof MOTIVOS_RECIBO)[number];

const ETIQUETAS: Record<MotivoRecibo, { es: string; en: string }> = {
  regalo_arranque: { es: 'Regalo de arranque', en: 'Starter gift' },
  pago_movil: { es: 'Pagó por pago móvil', en: 'Paid by mobile payment' },
  correccion: { es: 'Corrección del equipo', en: 'Team correction' },
  // «Abono» (Richard): saldo que Divoox le entrega a la persona, sin deuda.
  abono: { es: 'Abono', en: 'Balance from Divoox' },
  // «Fiado» (Richard): saldo a crédito; la persona lo debe y lo paga después.
  fiado: { es: 'Fiado', en: 'Balance on credit' },
  otro: { es: 'Carga del equipo', en: 'Team top-up' },
  paso_a_fiado: { es: 'Carga pasada a fiado', en: 'Top-up moved to credit' },
  pago_fiado: { es: 'Pago de fiado', en: 'Credit payment' },
  anulacion_fiado: { es: 'Fiado anulado', en: 'Credit voided' },
  anulacion_pago: { es: 'Pago de fiado anulado', en: 'Credit payment voided' },
};

export const esClaseCarga = (v: unknown): v is ClaseCarga =>
  typeof v === 'string' && (CLASES_CARGA as readonly string[]).includes(v);

export function etiquetaMotivoRecibo(motivo: string, idioma: 'es' | 'en'): string {
  const e = new Map(Object.entries(ETIQUETAS)).get(motivo) ?? ETIQUETAS.otro;
  return idioma === 'en' ? e.en : e.es;
}

/** El número que ve la persona: R-000124. */
export const numeroRecibo = (n: number) => `R-${String(n).padStart(6, '0')}`;

/** Las dos direcciones del recibo público (inglés sin prefijo, español con /es). */
export const RUTA_RECIBO_SALDO = '/balance-receipt/';
