/** C-CAMILA-AUDITOR: lo mínimo para ver las pruebas de aceptación en rojo. El arreglo va en los commits siguientes. */
export const temasDe: (
  textos: readonly string[],
  marcas?: readonly string[],
  avisoPrevio?: boolean,
) => string[] = () => ['sin_clasificar'];
export const diceQueSigue: (texto: string) => boolean = () => false;
export const diceQueYa: (texto: string) => boolean = () => false;
