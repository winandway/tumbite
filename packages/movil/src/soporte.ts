import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { type Api, SOLO_VIAJES } from '@tumbite/compartido';

/** El WhatsApp de soporte lo da el servidor (variable del sitio). Sin número, el botón no sale. */
function useSoporteDelServidor(api: Api) {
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

/**
 * C-IPHONE-SOLO-VIAJES (auditor de tiendas, 30 dic 2026): el iPhone de clientes no lleva botones que el
 * servidor encienda sin compilar. Ahí no hay WhatsApp de soporte: ni se pregunta el número. Queda
 * «Reportar un problema» y el correo.
 */
const SIN_WHATSAPP = {
  whatsapp: '',
  abrirWhatsapp: async (): Promise<unknown> => null,
};
export const useSoporte: typeof useSoporteDelServidor = SOLO_VIAJES
  ? () => SIN_WHATSAPP
  : useSoporteDelServidor;

/** C-CODIGO-LLEGA: abre el enlace de WhatsApp que arma el servidor. Solo WhatsApp sale de la app. */
export async function abrirEnlaceWhatsapp(enlace: string) {
  if (!enlace.startsWith('https://wa.me/')) throw new Error('enlace-no-valido');
  await Linking.openURL(enlace);
}
