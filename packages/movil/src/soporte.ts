import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import type { Api } from '@tumbite/compartido';

/** El WhatsApp de soporte lo da el servidor (variable del sitio). Sin número, el botón no sale. */
export function useSoporte(api: Api) {
  const [whatsapp, setWhatsapp] = useState('');
  useEffect(() => {
    api
      .pedir<{ whatsapp: string }>('GET', '/datos/publico')
      .then((r) => setWhatsapp(r.whatsapp))
      .catch(() => setWhatsapp(''));
  }, [api]);
  return {
    whatsapp,
    abrirWhatsapp: (texto = '') =>
      Linking.openURL(
        `https://wa.me/${whatsapp}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`,
      ),
  };
}

/** C-CODIGO-LLEGA: abre el enlace de WhatsApp que arma el servidor. Solo WhatsApp sale de la app. */
export async function abrirEnlaceWhatsapp(enlace: string) {
  if (!enlace.startsWith('https://wa.me/')) throw new Error('enlace-no-valido');
  await Linking.openURL(enlace);
}
