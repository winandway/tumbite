/**
 * C-POSTULACION-GERENTE (30 nov 2026): los valores fijos de «Postúlate como Gerente de Zona», los
 * mismos para la web, el servidor y el panel.
 */
export const ESTADOS_POSTULACION_GERENTE = [
  'nueva',
  'en_revision',
  'aprobada',
  'rechazada',
] as const;
export type EstadoPostulacionGerente = (typeof ESTADOS_POSTULACION_GERENTE)[number];

/** Horas al día que la persona puede dedicar al cargo. */
export const HORAS_POSTULACION_GERENTE = ['1-2', '3-4', '5-6', 'completo'] as const;
export type HorasPostulacionGerente = (typeof HORAS_POSTULACION_GERENTE)[number];
