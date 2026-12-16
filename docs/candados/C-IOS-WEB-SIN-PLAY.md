## C-IOS-WEB-SIN-PLAY (6 dic 2026, auditoría del reenvío a Apple) — todos los países

- **Qué se rompía:** las páginas web que la app de iPhone abre por dentro (términos, privacidad, guías, borrar la cuenta, alta de comercios) llevan el pie con los botones de Google Play, el menú «Descarga las apps» y el chat de IA. Apple lee eso como tiendas de otra plataforma (2.3.10) y como IA de terceros sin permiso (5.1.2).
- **Qué se hizo:** la app ya manda el agente `DivooxApp`. `apps/panel/public/app-ios.js` marca la página con `en-app-ios` solo si además es iPhone. El CSS esconde los enlaces a Google Play, `/download` y los botones de tienda, y `Sitio.tsx` no monta el chat de IA. En Android y en el navegador todo sigue igual.
- **14 dic 2026, C-MERCHANT-SIN-DORMIDOS:** el chat de ayuda YA NO se esconde en iPhone (Apple lo leyó como función escondida según el aparato, guía 5.6). `Sitio.tsx` lo monta siempre; su permiso de IA (C-PERMISO-IA-CHAT) cubre la 5.1.2. Lo único que sigue cambiando en iPhone son los enlaces a otra tienda.
- **Candado:** `apps/panel/src/sitio/enAppIos.test.ts` (solo iPhone con `DivooxApp` marca la página; la página carga el script; las reglas CSS y el chat sin montar están en su sitio).
- **Qué NO tocar:** no quitar `app-ios.js` de `index.html`; una pantalla web nueva con un enlace a otra tienda debe llevar su enlace a `play.google.com` o la clase `pie-tienda` para que el CSS la esconda.
- 7 dic 2026: en iPad las páginas se piden como «Macintosh»; con la marca «DivooxApp» también se esconden las tiendas y el chat. No quitar «Macintosh» de `app-ios.js`.
