/** Lo que ocupa la barra de abajo de Android, que algunos teléfonos no cuentan en el alto del teclado. */
export const BARRA_DE_ABAJO = 48;

/**
 * C-DIRECCION-SOBRE-EL-TECLADO (27 dic 2026) — todos los países, solo Android. Lo que hay que dejar libre debajo de
 * las sugerencias de dirección para poder deslizar hasta la última con el teclado abierto. En iPhone lo
 * hace el sistema (`automaticallyAdjustKeyboardInsets`). Sin teclado o sin sugerencias, nada.
 */
export function huecoDelTeclado(d: {
  sistema: string;
  altoTeclado: number;
  sugerencias: number;
}): number {
  if (d.sistema !== 'android' || d.altoTeclado <= 0 || d.sugerencias <= 0) return 0;
  return Math.ceil(d.altoTeclado) + BARRA_DE_ABAJO;
}

type Suscripcion = { remove: () => void };

/** Anota el alto del teclado al abrirse y lo vuelve a cero al cerrarse. Devuelve cómo dejar de escuchar. */
export function seguirTeclado(
  sistema: string,
  teclado: {
    alAbrir: (f: (alto: number) => void) => Suscripcion;
    alCerrar: (f: () => void) => Suscripcion;
  },
  poner: (alto: number) => void,
): (() => void) | undefined {
  if (sistema !== 'android') return undefined;
  const abre = teclado.alAbrir(poner);
  const cierra = teclado.alCerrar(() => poner(0));
  return () => {
    abre.remove();
    cierra.remove();
  };
}
