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

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Las 20 guías públicas de Divoox Flex salen en chino simplificado en /zh/docs, con selector de tres idiomas solo en Docs de Flex, hreflang zh-Hans y mapa del sitio. Revisé el diff de 7e36abbc9e: Docs en español e inglés sigue igual (mismas direcciones, mismo orden del buscador, mismo selector de dos), una dirección /zh fuera de Flex da 404, el superadmin no cambia y ningún enlace existente se rompe. Pruebas de Docs, textos públicos, rutaIdioma, selector y servidor en verde (48 archivos, 253 pruebas).
Qué puede romper: Casi nada: sin el prop selector el armazón dibuja lo de siempre, y fuera de /zh/docs el enlace devuelve el mismo destino. Si alguien enlaza /zh a algo que no es de Flex, da 404.
¿Puede esperar a la 1.0?: No. Es el requisito del primer cliente de Divoox Flex (importadora de China) y no toca el resto del sitio.
