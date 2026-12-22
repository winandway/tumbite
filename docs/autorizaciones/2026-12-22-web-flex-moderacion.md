# La política de privacidad cuenta el chat y la llamada del paquete de Flex (C-FLEX-MODERACION)

Módulo: web
Tipo: normal
Autor: sesión de tiendas y Flex comprador (Claude)
Ordenó: Gerencia
Cita: «Agrega bloquear y reportar en el chat y la llamada del paquete, en Driver y en la app Divoox, con su prueba en rojo y su candado. Lleva la rama al tren. Cuando entre a main, compila la 0.1.167 de Driver y la siguiente de Divoox desde main, pásalas por el auditor y súbelas a Google con APTO.» (Gerencia, 22 dic 2026, después del NO APTO del auditor de tiendas a Driver 0.1.166, que pidió además que la política de privacidad nombre el paquete de Flex).
Commit: 9d7095c7f0

## Qué se cambia

En la web solo cambia el texto de la política de privacidad (`apps/panel/src/sitio/legales.ts`) y su prueba (`legales.test.tsx`). En español y en inglés, la sección 2 cuenta que quien recibe un paquete de Divoox Flex puede escribirle y llamar por la app al conductor que lo lleva, que el chat se cierra al entregarse el paquete y que bloquear en ese chat también corta la llamada por la app. También dice que el chat y la llamada por la app no muestran el número de ninguno de los dos, y que el conductor sí ve, mientras hace la ruta, el teléfono de quien recibe que dio la empresa que envía (corregido tras la primera revisión del dueño). La lista de proveedores dice que LiveKit lleva también el audio de esa llamada, sin grabarlo. La fecha de la política pasa al 22 de diciembre de 2026. No cambia ninguna página, ni el diseño, ni lo que la web pide al servidor. El resto del cambio (fuera de la web) agrega reportar y bloquear al chat y la llamada del paquete en Driver, en la app Divoox, en el servidor y en la bandeja «Reportes» del panel.

## Por qué

El auditor de tiendas dio NO APTO a Driver 0.1.166: el chat y la llamada entre el comprador de un paquete y su conductor no dejaban bloquear ni reportar, y la política de contenido de usuarios de Google Play lo exige en todo chat entre dos personas. La llamada y el chat del paquete ya están en vivo desde el 21 dic (C-FLEX-COMPRADOR), pero la política de privacidad solo hablaba de pedidos y viajes. Google compara la política con lo que hace la app; si no lo nombra, la ficha queda expuesta a un rechazo.

## Riesgo y consecuencias

Es solo texto legal. Lo que podría salir mal es que la política prometa algo que la app no hace. Lo que dice está respaldado por el mismo cambio: las pruebas del servidor comprueban que bloquear esconde los mensajes y corta la llamada (`flexComprador/comprador.test.ts`), y la prueba de la política comprueba los dos idiomas. No toca dinero, ni datos, ni direcciones. Lo lee cualquiera que abra la política.

## Cómo se vuelve atrás

Revertir los commits 606f48b106 y 9d7095c7f0 por el tren (unos minutos). La política vuelve al texto del 21 de diciembre. Ojo: eso también quita bloquear y reportar del chat del paquete, así que antes hay que frenar la subida de Driver 0.1.168 a Google.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad ya nombra el chat y la llamada por la app del paquete de Flex, que están en vivo, y dice que bloquear corta esa llamada. También dice con claridad que el conductor ve el teléfono de quien recibe mientras hace la ruta. Así coincide con lo que Google Play compara contra la app.
Qué puede romper: solo dos párrafos y la lista de proveedores de la política, y su fecha. La primera revisión la devolví porque prometía que ninguno veía el número del otro, y el conductor sí lo ve; quedó corregido en los dos idiomas y la prueba no deja volver la frase vieja. Contrasté el resto con el código del servidor y de las apps. Las pruebas de la política y de los textos públicos pasan (82). La frase del bloqueo habla solo de la llamada por la app: el botón de llamar al teléfono de la entrega sigue ahí.
¿Puede esperar a la 1.0?: no. El chat y la llamada ya están en vivo, el auditor de tiendas dio NO APTO a Driver y pidió que la política nombre el paquete.
