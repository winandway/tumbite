/**
 * C-UN-SOLO-NOMBRE (Richard, 30 nov 2026): el panel donde el Gerente de Zona vende saldo vive en una
 * dirección en su idioma: /es/gerente en español y /manager en inglés. Las de antes (/agent y
 * /es/agent) redirigen con 301. Una sola pieza para el panel, el servidor y los mensajes.
 */
export const PANEL_GERENTE = { es: '/es/gerente', en: '/manager' } as const;

/** La dirección del panel en su idioma (y la de crear la contraseña, para quien la tenga). */
export const rutaPanelGerente = (idioma: 'es' | 'en', clave = false) =>
  `${idioma === 'en' ? PANEL_GERENTE.en : PANEL_GERENTE.es}${clave ? '/password' : ''}`;

/** Las direcciones viejas que redirigen con 301 a las nuevas. */
export function redireccionPanelGerente(ruta: string): string | null {
  const m = /^(\/es)?\/agent(\/password)?\/?$/.exec(ruta);
  if (!m) return null;
  return rutaPanelGerente(m[1] ? 'es' : 'en', Boolean(m[2]));
}

/** ¿Esta dirección (sin el prefijo de idioma) es el panel del Gerente? */
export const esPanelGerente = (ruta: string) =>
  /^\/(manager|gerente)(\/password)?$/.test(ruta);
