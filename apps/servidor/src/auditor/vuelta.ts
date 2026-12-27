/** C-CAMILA-AUDITOR: lo mínimo para ver las pruebas de aceptación en rojo. El arreglo va en los commits siguientes. */
export const PRESUPUESTO_AUDITOR = 1500;

export type ResultadoVuelta = {
  apagado: boolean;
  /** Mensajes de personas leídos en esta vuelta. */
  leidos: number;
  personas: number;
  asuntos: number;
  cambiados: number;
  /** Quedaron mensajes por leer para la vuelta siguiente. */
  faltan: boolean;
  /** Había mensajes por leer y alguno quedó dado por leído. */
  avanzo: boolean;
};

export const vueltaAuditor: (
  db: D1Database,
  opciones?: { ahora?: number; tope?: number },
) => Promise<ResultadoVuelta> = () =>
  Promise.resolve({
    apagado: false,
    leidos: 0,
    personas: 0,
    asuntos: 0,
    cambiados: 0,
    faltan: false,
    avanzo: false,
  });
