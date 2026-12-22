# Chino mandarín en el panel de empresas: piezas compartidas con la web aceptan un tercer idioma

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard, por Gerencia
Cita: Gerencia, por orden de Richard, pidió un tercer idioma en el panel de empresas de Divoox Flex para la importadora de China, con la opción «中文 (简体) - ZH» en el selector, y todo texto visible en chino, también el de las piezas compartidas que se ven dentro (entrar, casillas, dirección, foto y punto en el mapa); el resto del sitio, idéntico.
Commit: ccd501578a

## Qué se cambia

- `sitio/ElegirPunto.tsx`: el botón y los avisos de marcar el punto exacto tienen su versión en chino. El mapa recibe inglés.
- Dependencias: `SelectorIdioma.tsx` acepta una lista de opciones (sin lista, las dos de siempre con el mismo aspecto); `VersionPublicada.tsx` suma su chino; `Turnstile.tsx` pide el reto en chino; `CampoClave.tsx` y `SugerenciaCorreo.tsx` aceptan el idioma chino.
- Ninguna página de la web cambia: la web nunca pasa el chino.

## Por qué

El panel de empresas usa estas piezas para entrar, registrarse y marcar el punto de un centro. Sin el cambio, con el panel en chino saldrían en español.

## Riesgo y consecuencias

Bajo: el tipo del idioma solo se ensancha y los textos en español e inglés no cambian. Los barridos de la web (textos públicos, sin «Pronto», sin marca de IA, tres formas de pago, portada y pie) pasan, igual que la compilación del panel de empresas con su revisión de paquete.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. El panel de empresas vuelve a dos idiomas.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Las piezas compartidas que se ven en Flex (entrar, celular, casillas, punto exacto, versión) tienen su chino. Revisé el diff de ccd501578a: ninguna página de la web pública cambia, la web nunca pasa el chino, SelectorIdioma sin lista de opciones se ve y se comporta igual (misma etiqueta y mismo orden) y pasó el barrido de textos públicos.
Qué puede romper: Casi nada: solo se ensancha el tipo. Si una página pública pasara 'zh' por error, saldría en chino; los textos públicos y la prueba del selector lo vigilan.
¿Puede esperar a la 1.0?: No. Es el requisito del primer cliente de Divoox Flex (importadora de China), no toca la 1.0 del resto y se queda dentro de apps/flex.
