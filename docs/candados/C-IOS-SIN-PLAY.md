## C-IOS-SIN-PLAY (6 dic 2026, auditoría del reenvío a Apple) — todos los países

- **Qué se rompía:** si una cuenta entraba en la app equivocada, el botón «Abrir Divoox Driver / Merchant / Divoox» abría la ficha de Google Play también en iPhone. Una app de iPhone que manda a otra tienda es motivo de rechazo de Apple.
- **Qué se hizo:** `appDeLaCuenta(rol, idioma, sistema)` devuelve `enlace: null` en iOS, y `Acceso.tsx` solo pinta el botón si hay enlace. En iPhone queda el mensaje, que ya dice qué app usar. En Android y en la web todo sigue igual.
- **Candado:** `packages/movil/src/appDeLaCuenta.test.ts`. Comprueba que en iOS no hay enlace, y además recorre todas las pantallas de las tres apps: ninguna usa `GOOGLE_PLAY` sin mirar el sistema. La única excepción es el asistente de papeles, que solo invita a la app en Android desde el navegador. La prueba sale en rojo con el código viejo.
- **Qué NO tocar:** no agregar enlaces de Google Play a las apps sin la guarda de iOS. El enlace de la App Store entra cuando Apple apruebe cada app.
