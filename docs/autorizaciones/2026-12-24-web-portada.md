# Web pública de Divoox · Portada, Flex e inversión

Módulo: web
Tipo: normal
Autor: sesión SEO Actualización de Web, rama codex/web-divoox-aprobada
Ordenó: Richard
Cita: «Autorizo romper el congelamiento de web»
Commit: 19e9888d3d65441610930e9266312731d5891ded

## Qué se cambia

Integrar la portada aprobada en español e inglés, las redes y el pie de enlaces, Flex con sus capturas y una página bilingüe de inversión y alianzas. Mantener las rutas de campañas retiradas con su redirección a Gerentes de Zona. Proponer /investor-relations y /es/investor-relations para la información corporativa. Mantener la búsqueda real, las descargas, los anuncios vigentes, el soporte, los idiomas y los accesos por rol. Conservar el HTML público inicial, el mapa del sitio y la protección de los enlaces privados.

## Por qué

La revisión 52353b4 ofrece el enlace a las redes al final y carece de una página dedicada al modelo de inversión de la empresa. El 24 de diciembre se comprobó que /investors, /es/investors y /es/inversionistas responden 301 hacia los gerentes. /es/merchants y /es/drivers responden 200 con la portada en inglés y la dirección canónica de la raíz. No utilizarlas como destino de los botones. Inicio y Flex ya responden sin noindex. El prototipo local sí tiene noindex y no se debe subir como archivo estático.

## Riesgo y consecuencias

Afecta la entrada pública de todos los países. Se pueden perder los accesos de campañas, la búsqueda, los idiomas o la visibilidad de páginas en buscadores si se copia el prototipo directamente. Comprobar las entradas reales, enlaces anteriores, menú a 375 px y escritorio, textos sin JavaScript, destinos, metadatos y límites de tamaño. Mantener las tarifas y cobertura dinámicas existentes. Sin cambios de operaciones, cobros ni bases. La información de inversión no ofrece una ronda abierta ni promete resultados.

## Cómo se vuelve atrás

Revertir solo el cambio web de esta rama mediante Trenes. Comprobar la revisión exacta de YaDominios en los dos idiomas, la búsqueda, el panel, las descargas, las rutas de campaña y Flex. Verificar que el resto del tren sigue presente.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: las empresas encuentran Flex desde la portada, los visitantes ven las redes y los inversionistas tienen una página bilingüe propia que conserva las rutas de campañas.
Qué puede romper: la navegación por idioma, el buscador real, los enlaces a las apps y los destinos de campañas. Copiar el noindex del prototipo quitaría visibilidad a páginas públicas. Los destinos /es/merchants y /es/drivers devuelven la portada inglesa y no sirven como páginas propias.
¿Puede esperar a la 1.0?: Sí. En la revisión 52353b4, inicio y Flex responden 200 con títulos principales y direcciones canónicas correctas en ambos idiomas, sin noindex. El estado público indica funcionamiento normal a las 04:51 UTC del 24 de diciembre. La redirección de /es/investors a Gerentes de Zona corresponde a la retirada de franquicias. Los problemas de idioma en las dos rutas indicadas merecen revisión separada y no exigen reemplazar la portada. No hay evidencia de una emergencia que obligue a adelantar el rediseño. Para anticiparlo se requiere la excepción expresa de Richard para web y la firma independiente posterior.

## Revisión independiente tras la excepción de Richard

APROBADO por revisor-calidad para el módulo web en 2026c71757b2385a209ed72f67a0bd5fd3157ece. Se comprobó la excepción expresa de la cita, la conservación de los destinos del pie y las guías del mapa en las seis páginas compiladas, los metadatos y el menú de 375 px. Se devolvió y corrigió el despliegue del registro fuera de zona, con prueba en rojo y verde. En pruebas dirigidas pasaron 67 de sitio y servidor, 10 de textos y cobertura de zona y 24 de Docs. Esta firma del módulo no sustituye la preentrega, la verificación de la nube ni la lectura pública de Trenes.

## Revisión incremental de campañas

APROBADO por revisor-calidad en 3558dc62a8239fce67cfd71102ea35aa3f23e9bc. El índice y los datos estructurados se limitan a campañas vigentes. Las rutas conocidas vencidas responden 302 al catálogo del idioma y mantienen los parámetros de campaña. Se verificaron las dos regresiones en rojo y las 14 pruebas de marketing y redirecciones en verde. El mapa compilado pasó de 840 a 828 entradas. Sin cambios de cobro ni bases. Si se revierte este incremento, repetir la comprobación de campañas vencidas antes de publicar.

## Revisión incremental de metadatos

APROBADO por revisor-calidad en 5e38d713dd2dda6fa448658fcd488aaa9949862b. Los 828 HTML del mapa tienen un título y una descripción por página, únicos incluso después de decodificar entidades. Se verificaron los encabezados principales, las direcciones canónicas y la ausencia de noindex en esas páginas. Las seis entradas corporativas conservan 70 enlaces en el pie y aparecen en llms.txt. Verificación local del paquete generado.

## Revisión de marca y cierre del video

APROBADO por revisor-calidad en f3ad994347fd16c62e94ac4caa3b7f7e5f533180. Se comprobaron las reglas de visibilidad de marca y carga del logo. El cierre del video se ejecuta con un botón de diálogo y mantiene la pausa. Revisados el cierre en ambos idiomas a 375 y 1440 px y las cinco rutas de humo. Tres pruebas dirigidas pasaron. La prueba de salud de producción no se ejecutó localmente. Las nuevas referencias visuales de la nube requieren comprobación separada.

## Revisión de aislamiento de la cabecera

APROBADO por revisor-calidad en 19e9888d3d65441610930e9266312731d5891ded. Las reglas de cabecera se limitan a web-publica. Verifiqué que las referencias de panel-acceso no difieren de origin/main y revisé la hoja de contacto de las 42 referencias públicas de siete vistas, tres anchos y dos idiomas. Pasaron las 12 pruebas locales de menú, portada y pie. La comparación automática en la nube se verifica aparte.
