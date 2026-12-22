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
