import type { Estado, Evidencia, Razon } from './reglas';

/** C-CAMILA-AUDITOR: lo mínimo para ver las pruebas de aceptación en rojo. El arreglo va en los commits siguientes. */
export type Veredicto = { estado: Estado; razon: Razon; evidencia: Evidencia[] };
export const decidirEstado = (): Veredicto => ({
  estado: 'sin_evidencia',
  razon: 'sin_senal',
  evidencia: [],
});
