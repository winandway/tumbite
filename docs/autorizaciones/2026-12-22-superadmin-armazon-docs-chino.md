# Guías de Divoox Flex en chino en Docs: Enlace.tsx mantiene en chino los enlaces de Docs en chino

Módulo: superadmin-armazon
Tipo: normal
Autor: desarrollador (Claude), rama fase-flex-china-docs-zh
Ordenó: Richard, por Gerencia
Cita: «Las guías PÚBLICAS de Divoox Flex en Docs tienen que salir también en chino mandarín simplificado… el primer cliente de Flex es una importadora de China» (encargo del 22 dic 2026).
Commit: 7e36abbc9e

## Qué se cambia

Solo una dependencia del armazón: `apps/panel/src/Enlace.tsx`. El destino pasa por `enlaceDesde`, de la pieza liviana `apps/panel/src/docsEnChino.ts`. Esa función solo cambia algo cuando la página actual es `/zh/docs/…`: ahí, un enlace a una guía que tiene chino sigue en chino. En el panel del superadmin (`/panel/…`) el enlace queda igual que antes, porque `/panel` no es una página en chino ni en español.

## Por qué

La versión china de Docs vive en `/zh/docs/…`. Sin este cambio, los enlaces de una guía en chino llevarían a la misma guía en inglés.

## Riesgo y consecuencias

Bajo. Fuera de `/zh/docs` y `/es`, `enlaceDesde` devuelve el mismo destino que recibe: los enlaces del superadmin no cambian. Lo comprueban `guiasFlexZh.test.tsx` y `Docs.test.tsx`. `Enlace.tsx` no importa nada de `sitio/docs/`, así que el panel aparte de Flex compila igual.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. Las páginas `/zh/docs` dejan de existir y el resto del sitio queda igual.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Las 20 guías públicas de Divoox Flex salen en chino simplificado en /zh/docs, con selector de tres idiomas solo en Docs de Flex, hreflang zh-Hans y mapa del sitio. Revisé el diff de 7e36abbc9e: Docs en español e inglés sigue igual (mismas direcciones, mismo orden del buscador, mismo selector de dos), una dirección /zh fuera de Flex da 404, el superadmin no cambia y ningún enlace existente se rompe. Pruebas de Docs, textos públicos, rutaIdioma, selector y servidor en verde (48 archivos, 253 pruebas).
Qué puede romper: Casi nada: sin el prop selector el armazón dibuja lo de siempre, y fuera de /zh/docs el enlace devuelve el mismo destino. Si alguien enlaza /zh a algo que no es de Flex, da 404.
¿Puede esperar a la 1.0?: No. Es el requisito del primer cliente de Divoox Flex (importadora de China) y no toca el resto del sitio.
