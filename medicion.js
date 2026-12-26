// C-META-MEDICION (30 nov 2026): medición de los anuncios de Meta en divoox.com. El servidor pone este
// archivo en el <head> de cada página pública (apps/servidor/src/medicionMeta.ts) y, si hay ID del
// píxel, la etiqueta <meta name="divoox-meta-pixel">. Sin código en línea (política de seguridad).
//
// 1. Guarda de dónde llegó la visita (utm_*, fbclid, código de equipo de /join/<código>) en la cookie
//    propia `divoox_origen`; el servidor la lee al crear la cuenta.
// 2. Píxel de Meta: PageView en cada carga y en cada cambio de página de la web (SPA).
// 3. /join/<código> → ViewContent; toque en un enlace de Google Play → Lead (y el enlace lleva el
//    origen en `referrer`, para que la app lo lea con el Play Install Referrer). Cada evento sale del
//    navegador Y del servidor (API de Conversiones) con el MISMO event_id.
// 4. window.divooxMeta.track(evento, params, eventId): para la web de Driver y de Divoox (registro).
/* global document, location, history, navigator, window, crypto, Blob, URL, URLSearchParams, setTimeout */
(function () {
  if (window.divooxMeta) return;
  // Si el guion llegara a cargarse dos veces, solo cuenta el que está a la vista en window.
  var api = {};
  window.divooxMeta = api;
  function vigente() {
    return window.divooxMeta === api;
  }
  var COOKIE = 'divoox_origen';
  var DIAS = 30;
  var etiqueta = document.querySelector('meta[name="divoox-meta-pixel"]');
  // Control Global de Privacidad (GPC): con la señal encendida, nada de Meta (política, sección 3).
  var gpc = navigator.globalPrivacyControl === true;
  // C-META-FUERA-DE-LA-APP (1 dic 2026): dentro de la vista web de las apps de Divoox (su agente lleva
  // «DivooxApp») no se carga Meta: las apps no comparten nada por aquí.
  var enApp = /\bDivooxApp\b/.test(navigator.userAgent || '');
  var pixel =
    !gpc && !enApp && etiqueta && /^\d{10,20}$/.test(etiqueta.content) ? etiqueta.content : null;
  // C-META-SOLO-PRODUCCION (1 dic 2026): en pruebas y en vistas previas el navegador no manda eventos
  // reales a Meta (ensuciaban los datos de la campaña). Solo mide la pestaña abierta desde «Probar
  // eventos» con ?meta_prueba=1 en la dirección; la marca dura lo que dura esa pestaña.
  if (pixel && document.querySelector('meta[name="divoox-meta-prueba"]')) {
    var enPrueba;
    try {
      if (new URLSearchParams(location.search).get('meta_prueba') === '1')
        window.sessionStorage.setItem('divoox_meta_prueba', '1');
      enPrueba = window.sessionStorage.getItem('divoox_meta_prueba') === '1';
    } catch {
      enPrueba = new URLSearchParams(location.search).get('meta_prueba') === '1';
    }
    if (!enPrueba) pixel = null;
  }

  function leerCookie(nombre) {
    var partes = document.cookie ? document.cookie.split(';') : [];
    var hallada = null;
    partes.forEach(function (parte) {
      var p = parte.trim();
      if (hallada === null && p.indexOf(nombre + '=') === 0) hallada = p.slice(nombre.length + 1);
    });
    if (hallada === null) return null;
    try {
      return decodeURIComponent(hallada);
    } catch {
      return null;
    }
  }
  function limpio(v, max) {
    if (!v) return null;
    v = String(v).trim();
    return /^[\w.\-~%:+ ]+$/.test(v) ? v.slice(0, max || 120) : null;
  }
  function equipoDeRuta() {
    var m = /^(?:\/es)?\/join\/([A-Za-z0-9_-]{3,40})\/?$/.exec(location.pathname);
    return m ? m[1].toUpperCase() : null;
  }

  // ——— 1. Origen de la visita ———
  function guardarOrigen() {
    var q = new URLSearchParams(location.search);
    var antes = new URLSearchParams(leerCookie(COOKIE) || '');
    var nuevo = new URLSearchParams();
    var hayAnuncio = q.get('utm_source') || q.get('utm_campaign') || q.get('fbclid');
    // El último anuncio tocado manda (como la atribución de Meta); sin anuncio, se conserva el anterior.
    ['utm_source', 'utm_campaign', 'utm_content', 'fbclid'].forEach(function (clave) {
      var v = hayAnuncio ? limpio(q.get(clave), 500) : limpio(antes.get(clave), 500);
      if (v) nuevo.set(clave, v);
    });
    var equipo = equipoDeRuta() || limpio(q.get('team'), 40) || limpio(antes.get('team'), 40);
    if (equipo) nuevo.set('team', equipo.toUpperCase());
    var texto = nuevo.toString();
    if (!texto || texto === antes.toString()) return;
    document.cookie =
      COOKIE +
      '=' +
      encodeURIComponent(texto) +
      '; Max-Age=' +
      DIAS * 86400 +
      '; Path=/; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '');
  }
  try {
    guardarOrigen();
  } catch {
    /* sin cookies: la visita se mide igual */
  }

  // ——— 2. Píxel de Meta ———
  if (pixel) {
    // Código base oficial de Meta (fbevents.js), igual al que da el Administrador de eventos.
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        if (n.callMethod) n.callMethod.apply(n, arguments);
        else n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = !0;
      n.version = '2.0';
      n.queue = [];
      t = b.createElement(e);
      t.async = !0;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', pixel);
  }

  function idEvento() {
    try {
      if (crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch {
      /* navegador viejo */
    }
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  // C-DATOS-FUERA-DE-LA-CONSULTA y C-ENLACE-SECRETO-NO-SALE: el servidor ya no pone este guion en una
  // página que llega con un código o con datos de la persona en la consulta. Esto es el segundo
  // seguro, para los cambios de página sin recargar: con uno de estos parámetros en la dirección, el
  // píxel no manda nada (él lee la dirección completa) y la copia del servidor va sin ellos.
  var PRIVADOS = ['lat', 'lng', 'direccion', 'invitacion', 'token', 'code'];
  function llevaPrivado() {
    try {
      var q = new URLSearchParams(location.search);
      return PRIVADOS.some(function (p) {
        return !!q.get(p);
      });
    } catch {
      return true;
    }
  }
  function direccionLimpia() {
    try {
      var u = new URL(location.href);
      PRIVADOS.forEach(function (p) {
        u.searchParams.delete(p);
      });
      return u.toString().slice(0, 1000);
    } catch {
      return location.origin + location.pathname;
    }
  }

  /** Manda el evento por el píxel y (si `servidor`) su copia por el servidor, con el mismo id. */
  function track(evento, params, eventId, servidor) {
    if (!pixel) return null;
    var id = eventId || idEvento();
    try {
      if (!llevaPrivado()) window.fbq('track', evento, params || {}, { eventID: id });
    } catch {
      /* el píxel no cargó (bloqueador): queda la copia del servidor */
    }
    if (servidor) {
      var cuerpo = JSON.stringify({
        evento: evento,
        eventId: id,
        url: direccionLimpia(),
        params: params || undefined,
      });
      try {
        var b = new Blob([cuerpo], { type: 'application/json' });
        if (!(navigator.sendBeacon && navigator.sendBeacon('/datos/publico/meta-evento', b)))
          window.fetch('/datos/publico/meta-evento', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: cuerpo,
            keepalive: true,
            credentials: 'same-origin',
          });
      } catch {
        /* sin red: el píxel ya lo mandó */
      }
    }
    return id;
  }

  var ultimaRuta = null;
  function alCambiarDePagina() {
    if (!vigente()) return;
    var ruta = location.pathname + location.search;
    if (ruta === ultimaRuta) return;
    ultimaRuta = ruta;
    if (pixel && !llevaPrivado()) window.fbq('track', 'PageView');
    var equipo = equipoDeRuta();
    if (equipo)
      track('ViewContent', { content_name: 'join_driver', content_category: equipo }, null, true);
  }
  // La web es de una sola página: los cambios de página no recargan. Se escuchan los tres caminos.
  function vigilar(original) {
    return function () {
      var r = original.apply(this, arguments);
      setTimeout(alCambiarDePagina, 0);
      return r;
    };
  }
  if (typeof history.pushState === 'function') history.pushState = vigilar(history.pushState);
  if (typeof history.replaceState === 'function')
    history.replaceState = vigilar(history.replaceState);
  window.addEventListener('popstate', alCambiarDePagina);
  alCambiarDePagina();

  // ——— 3. Enlaces de Google Play ———
  var APPS = new Map([
    ['com.windoce.tumbite', 'play_customer'],
    ['com.windoce.tumbite.driver', 'play_driver'],
    ['com.windoce.tumbite.restaurants', 'play_restaurants'],
  ]);
  function conReferrer(href) {
    var u = new URL(href);
    if (u.searchParams.get('referrer')) return u.toString();
    var o = new URLSearchParams(leerCookie(COOKIE) || '');
    var r = new URLSearchParams();
    r.set('utm_source', o.get('utm_source') || 'divoox_web');
    r.set('utm_medium', o.get('utm_source') ? 'paid_social' : 'web');
    r.set('utm_campaign', o.get('utm_campaign') || 'web');
    if (o.get('utm_content')) r.set('utm_content', o.get('utm_content'));
    var equipo = equipoDeRuta() || o.get('team');
    if (equipo) r.set('team', equipo);
    u.searchParams.set('referrer', r.toString());
    return u.toString();
  }
  document.addEventListener(
    'click',
    function (ev) {
      if (!vigente()) return;
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      if (!a) return;
      var u;
      try {
        u = new URL(a.href);
      } catch {
        return;
      }
      if (u.hostname !== 'play.google.com' || u.pathname !== '/store/apps/details') return;
      var nombre = APPS.get(u.searchParams.get('id'));
      if (!nombre) return;
      try {
        guardarOrigen();
        a.href = conReferrer(a.href);
      } catch {
        /* el enlace sigue igual */
      }
      var params = { content_name: nombre };
      // C-META-ORIGEN-PLAY (1 dic 2026): fuera de /join vale el código de equipo que quedó del anuncio.
      var equipo =
        equipoDeRuta() || limpio(new URLSearchParams(leerCookie(COOKIE) || '').get('team'), 40);
      if (equipo) params.content_category = equipo;
      track('Lead', params, null, true);
    },
    true,
  );

  api.track = function (evento, params, eventId) {
    // Desde la web de Driver o de Divoox, cuando el servidor confirmó el registro: el servidor ya lo
    // mandó con `eventId`; aquí va la copia del navegador con el mismo id.
    return track(evento, params, eventId, false);
  };
  api.conReferrer = conReferrer;
})();
