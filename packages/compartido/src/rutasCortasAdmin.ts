/**
 * C-CAMILA-ENLACES-RICHARD (30 nov 2026) — todos los países. Las direcciones CORTAS del panel que llevan
 * al superadmin a su pantalla bajo la dirección privada: `/panel/<sección>` pide entrar (como cualquier
 * página del panel) y, con la sesión del equipo, salta a `/panel/control-<id>/<sección>`. Así un enlace
 * que viaja por WhatsApp o por correo nunca lleva escrita la dirección privada. Una sola lista: la usa
 * el panel para saltar y Camila para armar los enlaces de Richard.
 */
export const RUTAS_CORTAS_ADMIN = [
  // Las de siempre (nombres viejos en español).
  'restaurantes',
  'dinero',
  'repartidores',
  'zonas',
  'espera',
  'ciudades',
  'clientes',
  'camila',
  // C-VERIFICACIONES-EN-VIVO: el enlace del correo al equipo.
  'verifications',
  // Los enlaces de Richard por WhatsApp.
  'zones',
  'moto',
  'cities',
  'agents',
  'zone-managers',
  // C-CONTRATO-FIRMA: el enlace de Gerencia a los contratos de zona.
  'contracts',
  'manager-permissions',
  // C-AVISOS-GENERALES: el enlace de Gerencia a los borradores del tren.
  'driver-notices',
  // C-CASOS-SOPORTE: el enlace del correo de alarma y de las sesiones a la pantalla «Casos».
  'cases',
] as const;

const CORTAS = new Set<string>(RUTAS_CORTAS_ADMIN.map((r) => `/panel/${r}`));
const FICHA_VERIFICACION = /^\/panel\/verifications\/[A-Za-z0-9_-]{1,64}$/;

/** ¿Esta dirección del panel lleva al superadmin a su dirección privada? */
export function llevaABaseAdmin(ruta: string): boolean {
  return CORTAS.has(ruta) || FICHA_VERIFICACION.test(ruta);
}
