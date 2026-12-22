/* global location */
// C-DOMINIO-DIVOOX: la plataforma sirve las páginas fijas sin pasar por el servidor, así que el
// 301 de tumbite.com no llega a «/» ni a las páginas prerenderizadas. Este salto lo cubre en el
// navegador (la etiqueta canónica ya dice divoox.com para los buscadores). Misma lista que
// apps/servidor/src/dominio.ts. El sitio de pruebas (staging.tumbite.com) no salta.
// C-DOMINIO-DIVISIONES: el panel de Flex es un sitio aparte; si flex.divoox.com llega a este sitio,
// cada página va a la misma dirección en divoox.com (packages/compartido/src/divisiones.ts).
(function () {
  var h = location.hostname;
  var resto = location.search + location.hash;
  // La raíz de flex.divoox.com es el panel de empresas, nunca la portada (divisiones.ts).
  if (h === 'flex.divoox.com' && location.pathname === '/')
    return location.replace('https://divoox.com/panel/business' + resto);
  if (
    h === 'tumbite.com' ||
    h === 'www.tumbite.com' ||
    h === 'www.divoox.com' ||
    h === 'flex.divoox.com'
  )
    return location.replace('https://divoox.com' + location.pathname + resto);
})();
