# Divoox Flex aparte: los candados del armazón también barren la carpeta nueva del panel de empresas

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «ese panel es importante que tenga como su software aparte, como en unas carpetas aparte, por cuestiones de seguridad, separarlo»
Commit: c158762aaf

## Qué se cambia

Solo dos pruebas del armazón, ningún archivo que se publique. El panel de empresas se mudó de la carpeta del panel general a su propia app. Las dos pruebas que barren las pantallas (el candado del armazón y el de una tarjeta por caso) ahora miran también la carpeta nueva, con los mismos nombres de antes. La exención de una tarjeta por caso que tenía la pantalla de recargas locales del equipo pasa al archivo nuevo donde vive esa pantalla, que se separó del panel de empresas.

## Por qué

Sin este cambio, las pantallas mudadas quedarían fuera de los candados: una tarjeta sin sus botones dentro, o un menú armado a mano, pasaría sin que nadie lo vea.

## Riesgo y consecuencias

Bajo: no cambia lo que se publica. Las dos pruebas pasan con el cambio y siguen saliendo en rojo con un fallo plantado en la carpeta nueva.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos.
