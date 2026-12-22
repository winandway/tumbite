import { useEffect } from 'react';

/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): mientras el sitio aparte del panel de
 * empresas no está encendido, las empresas entran por divoox.com/panel/business. El día que se enciende
 * (variable FLEX_SITIO_URL del servidor), el panel de divoox.com las muda solo a flex.divoox.com, con
 * la misma dirección. La sesión no se pierde: el sitio aparte habla con la API de divoox.com.
 */
export function destinoDeMudanza(
  sitio: string | null | undefined,
  aqui: { origin: string; pathname: string; search: string },
): string | null {
  if (!sitio) return null;
  let u: URL;
  try {
    u = new URL(sitio);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.origin === aqui.origin) return null;
  return `${u.origin}${aqui.pathname}${aqui.search}`;
}

/**
 * Freno contra un ir y venir: si el subdominio todavía rebota a divoox.com (la variable se puso antes
 * de mover el dominio), la segunda vuelta en menos de un minuto se queda en divoox.com.
 */
const CLAVE = 'divoox-flex-mudanza';
function mudadoHacePoco(ahora = Date.now()): boolean {
  try {
    const antes = Number(sessionStorage.getItem(CLAVE) ?? '0');
    sessionStorage.setItem(CLAVE, String(ahora));
    return ahora - antes < 60_000;
  } catch {
    return false;
  }
}

/** En el panel de divoox.com: si el sitio aparte está encendido, va allá (una lectura, sin base). */
export function useMudanzaAlSitioAparte(
  activa: boolean,
  leer: () => Promise<{ sitio: string | null }>,
) {
  useEffect(() => {
    if (!activa) return;
    let vivo = true;
    leer()
      .then((r) => {
        const destino = destinoDeMudanza(r.sitio, window.location);
        if (!vivo || !destino || mudadoHacePoco()) return;
        window.location.replace(destino);
      })
      .catch(() => undefined); // sin respuesta se queda en divoox.com, que sigue sirviendo el panel
    return () => {
      vivo = false;
    };
  }, [activa, leer]);
}
