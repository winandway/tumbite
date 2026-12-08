// Tipos de reclasificarCamionetas.lib.mjs (C-CAMIONETA), para la prueba del servidor.
export type FilaCandidato = {
  id: string;
  marca?: string | null;
  modelo?: string | null;
  anio?: number | null;
  plazas?: number | null;
  carroceria?: string | null;
  estado: string;
  zona?: string | null;
};
export type CambioCarroceria = {
  id: string;
  vehiculo: string;
  anio: number | null;
  zona: string | null;
  estado: string;
  antes: { carroceria: string; plazas: number | null };
  despues: { carroceria: string; plazas: number | null };
};
export const CONSULTA_CANDIDATOS: string;
export function planReclasificar(filas: readonly FilaCandidato[]): CambioCarroceria[];
export function sentenciasDe(
  cambio: CambioCarroceria,
  actorId: string,
): { sql: string; params: unknown[] }[];
