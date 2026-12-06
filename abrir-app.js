// C-ENLACES-ABREN-APP (29 nov 2026): en Android, la página de un enlace de la app ofrece «Abrir en
// la app» (como DoorDash y Uber en la web del celular). Abre la app instalada en ESTA misma pantalla;
// si no está, su ficha de Google Play. En iPhone lo hace el aviso propio de Safari (etiqueta
// apple-itunes-app que pone el servidor). Dentro de una app (WebView) no se muestra.
/* global document, navigator, sessionStorage, localStorage, location, MutationObserver */
(function () {
  var guion = document.currentScript;
  var ua = navigator.userAgent || '';
  if (!guion || !/Android/i.test(ua) || /; wv\)/.test(ua)) return;
  var paquete = guion.getAttribute('data-paquete');
  var app = guion.getAttribute('data-app');
  if (!paquete) return;
  try {
    if (sessionStorage.getItem('divoox-abrir-app-cerrado') === '1') return;
  } catch {
    /* sin almacenamiento: se muestra igual */
  }
  // El idioma que eligió la persona en la app (Divoox Driver en inglés sirve la misma página con
  // lang="es"): primero su elección guardada, después la dirección (/es/…), la página y el celular.
  var elegido = '';
  try {
    elegido = localStorage.getItem('tumbite.idioma') || '';
  } catch {
    /* sin almacenamiento: se decide por la página */
  }
  var es =
    elegido === 'es' || elegido === 'en'
      ? elegido === 'es'
      : /^\/es(\/|$)/.test(location.pathname) ||
        /^es/i.test(document.documentElement.lang || navigator.language || '');
  var nombre =
    app === 'repartidor' ? 'Divoox Driver' : app === 'restaurante' ? 'Divoox Merchant' : 'Divoox';
  var tienda = 'https://play.google.com/store/apps/details?id=' + paquete;
  var destino =
    'intent://' +
    location.host +
    location.pathname +
    location.search +
    '#Intent;scheme=https;package=' +
    paquete +
    ';S.browser_fallback_url=' +
    encodeURIComponent(tienda) +
    ';end';

  function pintar() {
    if (document.getElementById('divoox-abrir-app')) return;
    var barra = document.createElement('div');
    barra.id = 'divoox-abrir-app';
    barra.setAttribute('role', 'region');
    barra.setAttribute('aria-label', es ? 'Abrir en la app' : 'Open in the app');
    barra.style.cssText =
      'position:fixed;left:0;right:0;top:0;z-index:2147483647;display:flex;align-items:center;gap:10px;' +
      'padding:10px 12px;background:#FFFFFF;border-bottom:1px solid #E3E3E3;box-shadow:0 2px 8px rgba(0,0,0,.08);' +
      'font-family:Montserrat,system-ui,-apple-system,sans-serif;color:#101010;box-sizing:border-box';
    var cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.textContent = '×';
    cerrar.setAttribute('aria-label', es ? 'Cerrar' : 'Close');
    cerrar.style.cssText =
      'border:0;background:none;font-size:22px;line-height:1;color:#666B73;padding:4px 6px;cursor:pointer';
    var icono = document.createElement('img');
    icono.src = '/icono.png';
    icono.alt = '';
    icono.width = 36;
    icono.height = 36;
    icono.style.cssText = 'border-radius:9px;flex:none';
    var textos = document.createElement('div');
    textos.style.cssText = 'flex:1;min-width:0;line-height:1.25';
    var t1 = document.createElement('div');
    t1.textContent = nombre;
    t1.style.cssText = 'font-family:Poppins,system-ui,sans-serif;font-weight:600;font-size:15px';
    var t2 = document.createElement('div');
    t2.textContent = es ? 'Ábrelo en la app' : 'Open it in the app';
    t2.style.cssText = 'font-size:13px;color:#666B73';
    textos.appendChild(t1);
    textos.appendChild(t2);
    var abrir = document.createElement('a');
    abrir.href = destino;
    abrir.textContent = es ? 'Abrir' : 'Open';
    abrir.setAttribute('data-testid', 'abrir-en-app');
    // C-ENLACES-ABREN-APP · contraste AA: el rojo oscuro de apoyo de Divoox (#C20A1A, 5,9:1 con el
    // blanco); el rojo principal #F20D20 con letra blanca no llega a 4,5:1.
    abrir.style.cssText =
      'flex:none;background:#C20A1A;color:#FFFFFF;text-decoration:none;font-family:Poppins,system-ui,sans-serif;' +
      'font-weight:600;font-size:15px;padding:9px 18px;border-radius:999px;white-space:nowrap';
    cerrar.onclick = function () {
      barra.remove();
      document.body.style.paddingTop = '';
      try {
        sessionStorage.setItem('divoox-abrir-app-cerrado', '1');
      } catch {
        /* nada */
      }
    };
    barra.appendChild(cerrar);
    barra.appendChild(icono);
    barra.appendChild(textos);
    barra.appendChild(abrir);
    document.body.appendChild(barra);
    document.body.style.paddingTop = barra.offsetHeight + 'px';
    // C-FRANJA-NO-TAPA (30 nov 2026): una ventana de la app (el selector de ciudad, una hoja, un
    // aviso) se dibuja fija arriba del todo; la franja le tapaba el botón de volver o cerrar y nadie
    // podía salir de ella en Android. Mientras haya una ventana abierta, la franja se esconde.
    var ajustar = function () {
      if (!barra.isConnected) return;
      var hayVentana = Boolean(document.querySelector('[aria-modal="true"]'));
      barra.style.display = hayVentana ? 'none' : 'flex';
      document.body.style.paddingTop = hayVentana ? '' : barra.offsetHeight + 'px';
    };
    if (typeof MutationObserver === 'function')
      new MutationObserver(ajustar).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-modal'],
      });
    ajustar();
  }
  if (document.body) pintar();
  else document.addEventListener('DOMContentLoaded', pintar);
})();
