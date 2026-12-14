import { IDIOMA_POR_DEFECTO, type Idioma, esIdioma, idiomaDeDireccion } from '@tumbite/compartido';

const LLAVE = 'tumbite.idioma';

/**
 * C-PANEL-EN-IDIOMA-DE-LA-APP: la página que abre una app trae su idioma en la dirección
 * («?idioma=en») y manda sobre el del teléfono; se guarda como elegido para las páginas siguientes.
 */
function idiomaDeLaApp(): Idioma | null {
  try {
    const desdeApp = idiomaDeDireccion(window.location.search);
    if (desdeApp) guardarIdioma(desdeApp);
    return desdeApp;
  } catch {
    return null;
  }
}

/** El idioma elegido se recuerda en este navegador. Si el almacenamiento falla, se usa el español. */
export function leerIdioma(): Idioma {
  const desdeApp = idiomaDeLaApp();
  if (desdeApp) return desdeApp;
  try {
    const guardado = localStorage.getItem(LLAVE);
    if (esIdioma(guardado)) return guardado;
  } catch {
    // Almacenamiento bloqueado (ventana privada): no es un error, se usa el idioma por defecto.
  }
  return navigator.language?.startsWith('es') ? 'es' : IDIOMA_POR_DEFECTO;
}

export function guardarIdioma(idioma: Idioma): void {
  try {
    localStorage.setItem(LLAVE, idioma);
  } catch {
    // Sin almacenamiento: el cambio vale solo para esta visita.
  }
}

/** Solo lo que la persona eligió a propósito en el selector (null si nunca eligió). */
export function idiomaElegido(): Idioma | null {
  const desdeApp = idiomaDeLaApp();
  if (desdeApp) return desdeApp;
  try {
    const guardado = localStorage.getItem(LLAVE);
    return esIdioma(guardado) ? guardado : null;
  } catch {
    return null;
  }
}
