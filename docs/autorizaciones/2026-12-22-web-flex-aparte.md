# Divoox Flex aparte: los candados de la web también barren la carpeta nueva del panel de empresas

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «ese panel es importante que tenga como su software aparte, como en unas carpetas aparte, por cuestiones de seguridad, separarlo»
Commit: c158762aaf

## Qué se cambia

Solo cuatro pruebas de la carpeta del sitio, ningún archivo que se publique: la de las tres formas de pago, la de «sin Pronto», la de «sin marca de IA» y la de los textos públicos. Cada una suma la carpeta nueva del panel de empresas a la lista de carpetas que barre. Ninguna página de la web cambia.

## Por qué

El panel de empresas se mudó de la carpeta del panel general a su propia app. Sin este cambio, sus textos quedarían fuera de los candados de la web: un «Muy pronto», un emoji o el nombre de una marca de IA pasarían sin que nadie lo vea.

## Riesgo y consecuencias

Bajo: no cambia lo que se publica. Las cuatro pruebas pasan, y con un «Muy pronto» y un emoji plantados en la carpeta nueva salen en rojo.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: revisé el diff de TresFormas, paisAbiertoSinPronto, sinMarcaIa y textosPublicos. Cada una conserva todas las carpetas que barría y suma apps/flex/src; ningún filtro ni expectativa se aflojó. Corrí las seis pruebas de los dos papeles: 58 de 58 pasaron.
Qué puede romper: nada que se publique, solo pruebas. Si el panel de empresas trae un texto con marca de IA, «pronto» de país abierto o un enlace suelto de App Store, ahora lo frenan, que es lo buscado.
¿Puede esperar a la 1.0?: no. Sin esto el panel de empresas quedaría fuera de los candados de textos de la web.
