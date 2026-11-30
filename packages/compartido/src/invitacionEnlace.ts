/**
 * C-INVITAR-LIDER-UN-PASO (21 nov 2026): el token del enlace personal de un líder invitado, en la
 * dirección con que se abre Driver (`…/driver/?invitacion=<token>` en la web, o el mismo parámetro en
 * el enlace de la app). null si no hay o no tiene la forma de un token.
 */
export function tokenDeEnlace(url: string | null): string | null {
  if (!url) return null;
  const m = /[?&]invitacion=([A-Za-z0-9_-]{16,64})(?:&|#|$)/.exec(url);
  // C-ENLACES-ABREN-APP: el enlace del correo (/driver/lead/<token>) ahora abre Driver directo.
  const l = /\/driver\/lead\/([A-Za-z0-9_-]{16,64})(?:[/?#]|$)/.exec(url);
  return m?.[1] ?? l?.[1] ?? null;
}

/**
 * C-ENLACES-ABREN-APP (29 nov 2026): el código de equipo o de línea del enlace de invitación
 * (divoox.com/join/<código>) con que se abrió Driver; queda puesto en «Código de invitación».
 */
export function codigoDeEquipo(url: string | null): string | null {
  if (!url) return null;
  const m = /^https?:\/\/[^/]+\/join\/([A-Za-z0-9_-]{3,32})(?:[/?#]|$)/.exec(url);
  // C-EQUIPO-JOIN-WEB (29 nov 2026): desde la página del enlace, «Crear mi cuenta en la web» abre la
  // Driver web con `?equipo=<código>`: el código queda puesto igual que al abrir la app.
  const w = /[?&]equipo=([A-Za-z0-9]{3,32})(?:&|#|$)/.exec(url);
  return (m?.[1] ?? w?.[1])?.toUpperCase() ?? null;
}

/** El enlace de una empresa de Flex o de la flota de un restaurante (/driver/join|fleet/<token>). */
export function esEnlaceDeEmpresa(url: string | null): boolean {
  return !!url && /\/driver\/(join|fleet)\/[A-Za-z0-9_-]{30,60}(?:[/?#]|$)/.test(url);
}
