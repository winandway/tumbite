# Web pública de Divoox · Portada, Flex e inversión

Módulo: web
Tipo: normal
Autor: sesión SEO Actualización de Web, rama codex/web-divoox-aprobada
Ordenó: Richard
Cita: «Autorizo romper el congelamiento de web»
Commit: ver revisión independiente del cambio web en el historial de esta rama.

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
