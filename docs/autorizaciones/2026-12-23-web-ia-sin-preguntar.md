# Autorización: web · la política de privacidad dice qué hace cada canal de soporte con la IA (commits 3fe7659f1e, 93d67ef7bb, ac89427499, a1866705d6, e9a85bdf51, 4be160b728, 56bb51d638, 2bb569a550 y 600aa6eeff)

Módulo: web
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-sin-permiso-23dic)
Ordenó: Gerencia
Cita: «La política de privacidad (es/en) y Docs dicen la verdad en el mismo cambio: por WhatsApp, web y correo los mensajes de ayuda se procesan con un proveedor externo de IA para responder; cómo pedir una persona. Sin marcas de IA.»
Commit: 600aa6eeff

## Qué se cambia

La política de privacidad (apps/panel/src/sitio/legales.ts y su prueba), en español y en inglés: el chat de soporte, WhatsApp y el correo; qué datos de la cuenta recibe el proveedor; las fotos y los audios por WhatsApp, con la excepción de las fotos de registro que se piden ahí; los casos; qué pasa con quien dijo que no (lo que se elige en la web o en la app vale ahí; por WhatsApp y por correo los mensajes de ayuda se procesan igual con el proveedor, pero solo lo que escribe en ese momento, sin los datos de su cuenta ni lo anterior); que por WhatsApp y por correo los datos de la cuenta van solo con el permiso dado en la app, y en el chat de la web con su línea; la lista de esos datos también en la parte de proveedores (nombre, país, ciudad, papel, estado de la cuenta y del vehículo, saldo, regalo de arranque, equipo y fallos reportados); que lo que el proveedor puede guardar en China incluye esos datos, con la misma condición; qué recibe si la persona no tiene cuenta; y cómo pedir una persona. No cambia la portada, el pie ni ninguna otra página. En Docs se corrigen solo las frases de las guías de soporte que prometían lo contrario. La línea del chat de la web va en el paso siguiente.

## Por qué

La política publicada dice que lo de WhatsApp se procesa con IA «solo si diste ese permiso». Con la orden de Richard eso deja de ser cierto, también para quien dijo que no, y Apple y Google Play exigen que la política diga lo que se hace.

## Riesgo y consecuencias

Es texto. Lo peor que puede pasar es una frase inexacta en los dos idiomas. El dueño y el auditor de tiendas compararon con el código las frases hasta ac89427499; las de a1866705d6, e9a85bdf51, 4be160b728 y 600aa6eeff esperan su nueva revisión.

## Cómo se vuelve atrás

Se revierten los nueve commits juntos y se publica por el tren. La política y el servidor van siempre juntos: revertir uno solo dejaría una promesa falsa.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: La política (es/en) y Docs dicen lo que hace el código: qué datos salen, con qué permiso, qué pasa con un «no» y cómo pedir una persona.
Qué puede romper: Es texto; el riesgo es que una frase quede inexacta si cambia el servidor, o que se publique la política sin el servidor o al revés.
¿Puede esperar a la 1.0?: no. Tiene que salir junto con el cambio de Camila; si no, la política publicada deja de ser cierta.
