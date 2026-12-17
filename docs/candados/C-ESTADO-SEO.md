## C-ESTADO-SEO · la página de estado aparece con lo que la gente busca (16 dic 2026, Richard por Gerencia) — todos los países · web pública

- **Qué se rompió:** el título era solo «Divoox Status» y la descripción no decía nada de «¿Divoox no funciona?», «Divoox caído» ni «is Divoox down»; no había datos estructurados.
- **Causa real:** la página prearmada tomaba el H1 y el primer párrafo, como cualquier otra.
- **Qué se hizo:** `SEO_ESTADO` y `datosEstado` (`apps/panel/src/sitio/estadoSeo.ts`), usados por `apps/panel/scripts/prerender.mjs` solo en /status y /es/status: título «Divoox Status: Is Divoox down? Live system status» / «Estado de Divoox: ¿Divoox no funciona o está caído?», descripción con la pregunta, y un WebPage de la organización Divoox. El H1 se queda «Divoox Status» / «Estado de Divoox», como status.claude.com, githubstatus.com y status.stripe.com [REA]. El buscador del sitio suma «caido», «divoox no funciona», «is divoox down» y «divoox status».
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/panel/src/sitio/estadoSeo.test.ts`; tras `npm run build -w apps/panel`, `dist/status.html` y `dist/es/status.html` traen ese título.
- **Qué NO tocar:** ninguna cifra prometida en el título ni en la descripción; el estado por región sigue apagado (`ESTADO_POR_REGION_ACTIVO`).
