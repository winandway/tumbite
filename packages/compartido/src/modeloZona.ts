/**
 * C-MODELO-GERENTE-ZONA (30 nov 2026, Richard) — todos los países.
 *
 * En cada zona de Divoox manda UN Gerente de Zona (empresario neutral, un solo código por zona). No hay
 * «presidentes» ni «dueños de línea» con control de su línea: las líneas de taxi solo se INVITAN a
 * unirse al equipo del Gerente de Zona. Fuente única: `docs/MODELO-GERENTE-DE-ZONA.md`.
 *
 * Esta bandera APAGA lo que era del modelo viejo de líneas con jefe, sin borrar datos ni código:
 * - Divoox Driver: la entrada «Equipo de taxi o mototaxi» (pedir entrada eligiendo una línea de la
 *   lista de la ciudad, pantalla del jefe de línea y «Sacar del equipo»).
 * - Servidor: la lista de líneas de la ciudad, pedir entrada eligiendo de la lista, sacar a un
 *   conductor, el formulario público «Registra tu línea» y el aviso de emergencia al jefe de la línea
 *   (el aviso al responsable de la zona y al equipo de Divoox sigue igual).
 * - Web: la página /register-line pasa a ser una invitación a unirse al equipo del Gerente de Zona, y
 *   las guías «Registra tu línea» y «Tu línea en Divoox Driver» salen de Docs.
 *
 * NO toca: «Mi equipo e invitaciones» del Gerente de Zona (contadores, Aceptar y Rechazar, WhatsApp),
 * el registro con el código de un equipo ni el enlace /join/<código>.
 * Solo se vuelve a encender con orden escrita de Richard.
 */
export const LINEAS_CON_JEFE_ACTIVAS = false;

/** Lo que se le dice a quien llega por un camino del modelo viejo (app vieja, enlace viejo). */
export const MENSAJE_EQUIPO_DE_ZONA = {
  es: 'En Divoox cada zona tiene un Gerente de Zona. Únete a su equipo con su código desde «Mi equipo e invitaciones».',
  en: 'On Divoox every zone has a Zone Manager. Join their team with their code from “My team and invitations.”',
} as const;

/**
 * C-VIDEO-LINEAS-RETIRADO (30 nov 2026, Richard): los videos del modelo viejo de líneas («¿Diriges una
 * línea de mototaxis o de taxis?», «Así arrancamos», «Así va a funcionar tu línea») no pueden verse en
 * ningún lado. Siguen en el almacén (nada se borra), pero el servidor no los sirve ni deja ponerlos en
 * la ayuda: cualquier archivo de `docs-video/` que empiece así responde 404.
 */
export const VIDEOS_RETIRADOS_PREFIJOS = [
  'taxi-and-mototaxi-lines-',
  'socios-',
  'asi-arrancamos-',
] as const;

export const videoRetirado = (archivo: string) =>
  VIDEOS_RETIRADOS_PREFIJOS.some((p) => archivo.toLowerCase().startsWith(p));
