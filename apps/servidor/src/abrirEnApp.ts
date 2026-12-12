import { aperturaEnApp } from '@tumbite/compartido';

/**
 * C-ENLACES-ABREN-APP (29 nov 2026): la página web de un enlace que es de una app (seguimiento,
 * invitación, Driver, Restaurants…) no deja a la persona atrapada en la web si tiene la app:
 *
 * - iPhone: el aviso propio de Safari («Abrir» / «Ver») con la dirección exacta (`app-argument`),
 *   como DoorDash y Uber. Safari lo muestra solo y decide si dice «Abrir» (app instalada).
 * - Android: la franja «Abrir en la app» (archivo /abrir-app.js, sin código en línea por la política
 *   de seguridad), que abre la app instalada en esa pantalla o, si no está, su ficha de Google Play.
 *
 * El enlace tocado desde WhatsApp, el correo o un SMS ya abre la app directo (Universal Links y App
 * Links); esto cubre el caso de quien llega a la web igual (lo pegó en el navegador, lo abrió dentro
 * de otra app o eligió antes «abrir en Safari»).
 */
export function conAbrirEnApp(res: Response, ruta: string, url: string): Response {
  if (!res.headers.get('content-type')?.includes('text/html')) return res;
  if (typeof HTMLRewriter === 'undefined') return res;
  const sinIdioma = ruta === '/es' || ruta.startsWith('/es/') ? ruta.slice(3) || '/' : ruta;
  const datos = aperturaEnApp(sinIdioma);
  if (!datos) return res;
  const u = new URL(url);
  const destino = `https://${u.host}${sinIdioma}${u.search}`;
  const attr = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return new HTMLRewriter()
    .on('head', {
      element(e) {
        e.append(
          // C-IPHONE-SOLO-VIAJES: el aviso de Safari solo donde la app de iPhone abre esa ruta.
          (datos.enIphone
            ? `<meta name="apple-itunes-app" content="app-id=${datos.appStoreId}, app-argument=${attr(destino)}">`
            : '') +
            `<script src="/abrir-app.js" defer data-paquete="${datos.paquete}" data-app="${datos.app}"></script>`,
          { html: true },
        );
      },
    })
    .transform(res);
}
