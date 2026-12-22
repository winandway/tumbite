/* global location */
// C-DOMINIO-DIVOOX: la plataforma sirve las páginas fijas sin pasar por el servidor, así que el
// 301 de tumbite.com no llega a «/» ni a las páginas prerenderizadas. Este salto lo cubre en el
// navegador (la etiqueta canónica ya dice divoox.com para los buscadores). Misma lista que
// apps/servidor/src/dominio.ts. El sitio de pruebas (staging.tumbite.com) no salta.
// C-DOMINIO-DIVISIONES: en flex.divoox.com la raíz va a la página de Flex y lo que no es de Flex a
// divoox.com. Misma lista que packages/compartido/src/divisiones.ts.
(function () {
  var h = location.hostname;
  var resto = location.search + location.hash;
  if (h === 'tumbite.com' || h === 'www.tumbite.com' || h === 'www.divoox.com')
    return location.replace('https://divoox.com' + location.pathname + resto);
  if (h !== 'flex.divoox.com') return;
  var p = location.pathname;
  if (p === '/' || p === '') return location.replace('/flex' + resto);
  if (p === '/es' || p === '/es/') return location.replace('/es/flex' + resto);
  var r = p.indexOf('/es/') === 0 ? p.slice(3) : p;
  var deFlex = ['/flex', '/panel', '/track'].some(function (x) {
    return r === x || r.indexOf(x + '/') === 0;
  });
  if (deFlex || r.indexOf('/deliver/') === 0 || r.indexOf('/driver/join/') === 0) return;
  location.replace('https://divoox.com' + p + resto);
})();
