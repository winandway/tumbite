## C-VERSION-A-LA-VISTA · El número de versión se ve arriba en el perfil de las tres apps y en Google Play (30 dic 2026, Richard) — todos los países · Divoox, Driver, Merchant

- **Qué faltaba:** Richard y varios conductores buscaron la versión y no la encontraron. Existía (C-VERSION-VISIBLE), pero al final de la cuenta, en letra de 11 y gris claro. La página de Google Play en la web no enseña el número [OBS, 30 dic, las tres fichas].
- **Por qué importa:** la gente espera la 1.0 como versión estable y tiene que poder ver en cuál va.
- **Qué se hizo:**
  1. `VersionArriba` (`packages/movil/src/version.tsx`): «Versión 0.1.248», arriba en la pestaña «Cuenta» de Driver, Mi cuenta de Divoox (las dos variantes) y Más de Merchant. En la web no sale: ahí no hay versión instalada y un «0.1.0» se leería como una app vieja.
  2. La línea del final sigue, en letra de 14 y gris legible, con la compilación y el commit para soporte.
  3. `scripts/tiendas/notas-version.mjs`: las novedades de cada versión empiezan por «Versión 0.1.N» en los dos idiomas, aunque nadie escriba notas. Si pasan de 500 letras, falla antes de subir.
- **Cómo comprobar (vistas en ROJO):** `npx vitest run --coverage=false apps/servidor/src/versionVisibleApps.test.ts packages/compartido/src/version.test.ts scripts/tiendas/notasVersion.test.mjs`; en pantalla, `e2e/recorrido/versionVisible.spec.ts`.
- **Límites:** hace falta una versión nueva de cada app. En iPhone la tienda sigue diciendo su propia versión (C-VERSION-VISIBLE); dentro de la app el número es el de la compilación.
- **Al pasar a la 1.0:** `versionDePlay` lee la base de `app.json` al subir. No promover con `YA_SUBIDA` una compilación hecha con la base vieja: Google diría un número y la app otro.
- **Sin ver todavía:** el número de arriba en una compilación instalada (en la web no sale).
- **Qué NO tocar:** no volver a esconderla solo al final ni en letra chica; no escribir el número a mano en las novedades.
