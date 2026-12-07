/* global navigator, document */
// C-IOS-WEB-SIN-PLAY (6 dic 2026, auditoría del reenvío a Apple) — todos los países. Las páginas que la
// app de iPhone abre por dentro (términos, privacidad, guías, borrar la cuenta, alta de comercios…)
// llevan el agente «DivooxApp». En iPhone esas páginas no muestran tiendas de otra plataforma ni el
// chat de IA (la regla 2.3.10 y el permiso de IA de terceros): se marca la página y el CSS lo esconde.
(function () {
  var ua = navigator.userAgent || '';
  if (/\bDivooxApp\b/.test(ua) && /iPhone|iPad|iPod|Macintosh/.test(ua))
    document.documentElement.classList.add('en-app-ios');
})();
