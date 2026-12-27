/**
 * C-CAMILA-AUDITOR: de quién depende lo que no quedó resuelto. Del equipo o de la persona, solo si un registro
 * de su reclamo lo dice (o un caso abierto). Si no consta, «sin saber»: nunca por descarte. Si fue una falla
 * de Camila lo decide quien revisa la muestra a mano, no este código.
 */
export const QUIENES = ['equipo', 'persona', 'sin_saber'] as const;
export type Quien = (typeof QUIENES)[number];

/** Lo único que se sabe, si todo lo que consta dice lo mismo. */
export function elUnico(quienes: readonly Quien[]): Quien {
  const saben = new Set(quienes.filter((q) => q !== 'sin_saber'));
  return saben.size === 1 ? ([...saben][0] ?? 'sin_saber') : 'sin_saber';
}

/**
 * Por qué la app no lo dejó conectarse (`conexion_intentos`, «motivo» o «motivo:detalle») y de quién depende.
 * Lista cerrada. No está lo que puede ser de cualquiera de los dos, como un papel «por subir o por aprobar».
 */
const POR_MOTIVO = new Map<string, Quien>([
  ['servicio_sin_aprobar:pendiente_aprobacion', 'equipo'],
  ['version_vieja', 'persona'],
  ['cara', 'persona'],
  ['foto_vehiculo', 'persona'],
  ['documento_pendiente:documento', 'persona'],
  ['documento_pendiente:licencia', 'persona'],
  ['documento_pendiente:seguro', 'persona'],
]);
export const quienPorMotivo = (motivo: string, detalle: string | null): Quien =>
  POR_MOTIVO.get(motivo) ?? POR_MOTIVO.get(`${motivo}:${detalle ?? ''}`) ?? 'sin_saber';

/** La razón y de quién depende viajan juntas en la columna `razon`: «sigue_sin_atender:equipo». */
export const conQuien = (razon: string, quien: Quien | null) =>
  quien ? `${razon}:${quien}` : razon;
export function partirRazon(guardada: string): { razon: string; depende: Quien | null } {
  const [razon = '', quien] = guardada.split(':');
  return { razon, depende: QUIENES.find((q) => q === quien) ?? null };
}
