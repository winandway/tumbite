/**
 * C-POSTULACION-GERENTE (30 nov 2026): los valores fijos de «Postúlate como Gerente de Zona», los
 * mismos para la web, el servidor y el panel.
 *
 * C-CANDIDATO-GERENTE (15 dic 2026): el camino de un candidato es nuevo → llamado → entrevista →
 * aprobado o descartado. Los valores guardados no cambian (una base vieja sigue igual): «en_revision»
 * se lee «Llamado» y «rechazada» se lee «Descartado».
 */
export const ESTADOS_POSTULACION_GERENTE = [
  'nueva',
  'en_revision',
  'entrevista',
  'aprobada',
  'rechazada',
] as const;
export type EstadoPostulacionGerente = (typeof ESTADOS_POSTULACION_GERENTE)[number];

/** Cómo se lee cada estado en el panel. */
export const TEXTO_ESTADO_POSTULACION: Record<
  EstadoPostulacionGerente,
  { es: string; en: string }
> = {
  nueva: { es: 'Nuevo', en: 'New' },
  en_revision: { es: 'Llamado', en: 'Called' },
  entrevista: { es: 'Entrevista', en: 'Interview' },
  aprobada: { es: 'Aprobado', en: 'Approved' },
  rechazada: { es: 'Descartado', en: 'Dismissed' },
};

/** Horas al día que la persona puede dedicar al cargo. */
export const HORAS_POSTULACION_GERENTE = ['1-2', '3-4', '5-6', 'completo'] as const;
export type HorasPostulacionGerente = (typeof HORAS_POSTULACION_GERENTE)[number];
