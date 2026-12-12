/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, segunda pasada del auditor de tiendas): el visor de páginas de
 * una app que lo pida («soloLaPagina») muestra SOLO la página que la app abrió. Desde los términos o
 * la privacidad se podía seguir por la cabecera y el pie al resto del sitio (comida, guías, Flex, el
 * panel). Con esto, cualquier otro enlace sale al navegador del teléfono y el visor se queda donde
 * estaba. Lo pide la app al montarse; nunca se decide por aparato ni por cuenta.
 */
const PUENTE = '/datos/cuentas/puente/';
const sinBarra = (ruta: string) => (ruta.length > 1 ? ruta.replace(/\/+$/, '') || '/' : ruta);

/** La página (origen y ruta, sin búsqueda ni ancla) que una dirección termina mostrando. */
export function paginaDe(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    // El puente de sesión deja la cookie y lleva a su destino «a», siempre dentro del mismo sitio.
    if (u.pathname.startsWith(PUENTE)) {
      const destino = new URL(u.searchParams.get('a') ?? '/', u.origin);
      return destino.origin === u.origin ? `${u.origin}${sinBarra(destino.pathname)}` : null;
    }
    return `${u.origin}${sinBarra(u.pathname)}`;
  } catch {
    return null;
  }
}

/** ¿Ir a `destino` es quedarse en la página que se abrió con `abierta`? */
export function sigueEnLaPagina(abierta: string, destino: string): boolean {
  if (destino === 'about:blank' || destino === abierta) return true;
  const pagina = paginaDe(abierta);
  return pagina !== null && paginaDe(destino) === pagina;
}

/** Solo estas direcciones salen al navegador o a las apps del teléfono. */
export function puedeSalirAfuera(url: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(url);
}

/**
 * Lo que corre dentro de la página: un toque en un enlace que lleva a OTRA página no navega (ni por
 * el enrutador del sitio, que no recarga); se le avisa a la app para que lo abra afuera.
 */
export function guionSoloLaPagina(abierta: string): string {
  const pagina = JSON.stringify(paginaDe(abierta));
  return `(function () {
  var pagina = ${pagina};
  function misma(h) {
    try {
      var u = new URL(h, location.href);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      var r = u.pathname.length > 1 ? u.pathname.replace(/\\/+$/, '') || '/' : u.pathname;
      return u.origin + r === pagina;
    } catch (e) {
      return true;
    }
  }
  document.addEventListener(
    'click',
    function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (h.charAt(0) === '#' || misma(a.href)) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      window.ReactNativeWebView.postMessage(JSON.stringify({ afuera: a.href }));
    },
    true
  );
})();
true;`;
}
