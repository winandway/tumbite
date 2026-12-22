# Guías de Divoox Flex en chino en Docs: el armazón del sitio admite el selector de tres idiomas

Módulo: web
Tipo: normal
Autor: desarrollador (Claude), rama fase-flex-china-docs-zh
Ordenó: Richard, por Gerencia
Cita: «Las guías PÚBLICAS de Divoox Flex en Docs tienen que salir también en chino mandarín simplificado… el primer cliente de Flex es una importadora de China» (encargo del 22 dic 2026).
Commit: 7e36abbc9e

## Qué se cambia

Dos archivos del módulo web, sin tocar nada de lo que se ve hoy:

- `apps/panel/src/sitio/Sitio.tsx`: el armazón recibe un `selector` opcional. Sin él dibuja el selector de dos idiomas de siempre. En Docs de Flex `App.tsx` le pasa el selector de tres idiomas de la pieza de Flex (`IDIOMAS_FLEX`, «中文 (简体) - ZH»).
- `apps/panel/src/Enlace.tsx` (dependencia): el destino pasa por `enlaceDesde`, de la pieza liviana `apps/panel/src/docsEnChino.ts`. En una página `/zh/docs`, un enlace a una guía que tiene chino sigue en chino y lo demás va en inglés. En `/es` y en inglés el resultado es el mismo de antes.

Lo demás del trabajo vive fuera del módulo: Docs, `App.tsx`, `rutaIdioma.ts`, el prearmado y el servidor.

## Por qué

La versión china de Docs vive en `/zh/docs/…`. Sin estos dos cambios no se puede elegir el chino desde la guía, y los enlaces de una guía en chino llevarían a la misma guía en inglés.

## Riesgo y consecuencias

Bajo. Sin el prop `selector`, `Sitio` se comporta exactamente como antes, y la prueba `SelectorIdioma.test.tsx` pasa. Fuera de `/zh/docs`, `enlaceDesde` devuelve lo mismo que antes, lo confirman `Docs.test.tsx` y `guiasFlexZh.test.tsx`. `Enlace.tsx` no importa nada de `sitio/docs/`, así que el panel aparte de Flex compila igual.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. Las páginas `/zh/docs` dejan de existir y el resto del sitio queda igual.
