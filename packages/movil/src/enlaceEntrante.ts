import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

/**
 * C-ENLACES-ABREN-APP (29 nov 2026): el enlace de divoox.com con que se abrió la app (en frío) o que
 * llegó con la app ya abierta (WhatsApp, correo, SMS). Las pantallas lo leen para abrir lo suyo: la
 * invitación de una empresa, el código de un equipo, la invitación de líder.
 */
export function useEnlaceEntrante(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    Linking.getInitialURL()
      .then((u) => {
        if (vivo && u) setUrl((antes) => antes ?? u);
      })
      .catch(() => {
        // Sin enlace de arranque: la app abre como siempre.
      });
    const sub = Linking.addEventListener('url', (e) => setUrl(e.url));
    return () => {
      vivo = false;
      sub.remove();
    };
  }, []);
  return url;
}
