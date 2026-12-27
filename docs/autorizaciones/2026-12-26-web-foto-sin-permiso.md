# Política de privacidad: la foto del catálogo ya no pide permiso en Android ni en la web

Módulo: web
Tipo: normal
Autor: sesión de Merchant en la Mac 2019 (rama fase-merchant-sin-permiso-fotos-26dic)
Ordenó: Richard
Cita: «quita la pantalla del permiso de fotos en Android y web. Y queda totalmente prohibido estar colocando, haciéndole firmar cosas a la gente, asustándolo. Eso solamente se hace si Google nos obliga a nosotros.» (26 dic 2026, en el chat de la sesión de Merchant de la Mac 2019; el relevo de Merchant de Gerencia del mismo día pide lo mismo).
Commit: 8486e07075 y f0f633d04a

## Qué se cambia

Todos los países, en español y en inglés.

- `apps/panel/src/sitio/legales.ts`, política de privacidad, un solo párrafo: «Fotos del catálogo de una tienda». Ahora dice que en Android y en la web no se pide nada más y que una línea junto al botón lo recuerda; que en Divoox Merchant para iPhone sí se pide permiso antes de la primera foto, y que ese permiso se quita en «Más». Ya no dice que en el panel de comercios se quita en «Productos», porque ahí ya no existe. La primera mitad del párrafo (el proveedor externo, sin país y sin «solo en ese momento») es el mismo texto que trae la rama `fase-camila-android-sin-permiso-26dic`, para que no choquen al unirse.
- El párrafo siguiente, «Fotos de la carta», ya no promete «solo en ese momento»: dice que se analiza de la misma forma y con las mismas condiciones del proveedor, y que la mandamos solo cuando la eliges. Tampoco nombra país en la traducción del menú. Es el texto de la rama `fase-camila-android-sin-permiso-26dic`, copiado tal cual (primera devolución del dueño).
- El aviso del servidor al iPhone sin permiso vuelve a decir que actualice Divoox Merchant (segunda devolución del dueño; fuera de este módulo).
- `apps/panel/src/sitio/legales.test.tsx`: afirmaciones nuevas del texto del catálogo y de la carta, y dos de que ya no nombra el panel. Ninguna prueba se quitó ni se saltó.
- Fuera de este módulo, en el mismo commit: la pieza compartida, el servidor, Merchant, el panel de comercios, la guía de Docs y el candado C-COMERCIO-FOTO-SIN-PERMISO.

## Por qué

La política tiene que decir lo que hace el producto. Desde este cambio, Android y la web leen la foto sin preguntar; si la política siguiera diciendo «antes de mandar la primera foto te pedimos permiso» para todos, mentiría. La ventana se quita porque frena al dueño justo cuando arma su primer menú: el 14 de diciembre había 113 comercios registrados en Venezuela y 2 con productos.

## Riesgo y consecuencias

- Es un texto legal público. Un comercio que había dicho que no en Android o en el panel ahora puede leer fotos sin que se le vuelva a preguntar; según el relevo de Gerencia, la tabla de ese permiso estaba vacía en producción, así que no hay nadie en ese caso (dato del relevo, no medido por esta sesión).
- La política y el servidor tienen que publicarse juntos, en el mismo tren.
- La rama `fase-camila-android-sin-permiso-26dic` toca el mismo párrafo: la que entre segunda tendrá que unir a mano la segunda mitad.
- El iPhone no cambia.

## Cómo se vuelve atrás

Se revierten los dos commits (8486e07075 y f0f633d04a) juntos (política, servidor, app y panel a la vez). No hay datos que deshacer: no se borra ninguna respuesta guardada. Tarda lo que tarda un tren.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad dice en los dos idiomas lo que hace el producto: en Android y en la web la foto se lee sin pedir permiso, en el iPhone se sigue pidiendo, y la foto de la carta ya no promete «solo en ese momento».
Qué puede romper: hasta que la versión nueva de Merchant llegue a Google Play, el Android instalado seguirá mostrando la ventana que la política ya no menciona; si la política y el servidor se publican por separado, uno de los dos queda diciendo algo falso; y para volver atrás hay que revertir los dos commits (8486e07075 y f0f633d04a), no uno.
¿Puede esperar a la 1.0?: No. La ventana frena al comercio cuando arma su primer menú, Richard ordenó quitarla y la política tiene que salir en el mismo tren.
