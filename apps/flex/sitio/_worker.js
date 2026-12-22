/* global Request, Response, URL */
/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): el sitio aparte del panel de empresas de
 * Divoox Flex (flex.divoox.com). Los archivos (la página, el código, las letras, el logo) los sirve la
 * plataforma antes de llegar aquí. Esta pieza solo hace dos cosas:
 * 1. Una dirección del panel que no es un archivo (/panel/business/envios, la invitación del dueño…)
 *    recibe la página del panel, que arma la pantalla en el navegador.
 * 2. Cabeceras de seguridad: nadie mete el panel dentro de otra página, nada se indexa.
 * No tiene base, ni claves, ni API: la API vive en divoox.com.
 */
const SEGURIDAD = {
  'x-frame-options': 'DENY',
  'content-security-policy': "frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-robots-tag': 'noindex, nofollow',
};

/** ¿Es una página (y no un archivo, ni la API)? Solo esas reciben la página del panel. */
export function esPagina(url, metodo) {
  if (metodo !== 'GET' && metodo !== 'HEAD') return false;
  const ruta = url.pathname;
  if (ruta.startsWith('/datos') || ruta.startsWith('/media') || ruta.startsWith('/assets/'))
    return false;
  return !/\.[a-z0-9]{1,8}$/i.test(ruta);
}

function conSeguridad(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SEGURIDAD)) r.headers.set(k, v);
  return r;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!esPagina(url, request.method)) {
      return conSeguridad(new Response('Not found', { status: 404 }));
    }
    const pagina = await env.ASSETS.fetch(
      new Request(new URL('/', url), { method: request.method }),
    );
    const r = conSeguridad(pagina);
    r.headers.set('cache-control', 'no-cache');
    return r;
  },
};
