## C-PAGINA-EN-APP — términos, privacidad y guías se abren dentro de la app (2 nov 2026) — todos los países

- **Qué pasaba:** un restaurante reportó que al tocar «términos y condiciones» la app lo sacaba al navegador.
- **Qué se hizo:** `packages/movil/src/PaginaEnApp.tsx`: `abrirPagina(url)` y `<VisorPaginas />` (visor web dentro de la app con «Listo» y «Abrir en el navegador», como el navegador interno de DoorDash y Uber Eats), montado una vez en `SesionProvider`. En la web abre la dirección como siempre. Lo usan Acceso (términos, términos del repartidor, privacidad), el menú de la cuenta (guías, privacidad, borrar cuenta), la conversación de un caso y los términos del repartidor en el inicio del Driver.
- **Prueba:** `packages/compartido/src/paginaEnApp.test.ts` (en rojo si vuelve un `Linking.openURL` a una página legal).
- **Qué NO tocar:** lo del panel web con sesión (`/panel/...`) sigue en el navegador: dentro del visor pediría entrar otra vez.
