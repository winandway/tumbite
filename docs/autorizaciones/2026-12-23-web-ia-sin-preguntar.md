# Autorización: web · la política de privacidad dice qué hace cada canal de soporte con la IA (commits 3fe7659f1e, 93d67ef7bb y ac89427499)

Módulo: web
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-sin-permiso-23dic)
Ordenó: Gerencia
Cita: «La política de privacidad (es/en) y Docs dicen la verdad en el mismo cambio: por WhatsApp, web y correo los mensajes de ayuda se procesan con un proveedor externo de IA para responder; cómo pedir una persona. Sin marcas de IA.»
Commit: ac89427499

## Qué se cambia

Solo la política de privacidad (apps/panel/src/sitio/legales.ts y su prueba), en español y en inglés: el chat de soporte, WhatsApp y el correo; qué datos de la cuenta recibe el proveedor; las fotos y los audios por WhatsApp, con la excepción de las fotos de registro que se piden ahí; los casos; qué pasa con quien dijo que no; y cómo pedir una persona. No cambia la portada, el pie ni ninguna otra página. La línea del chat de la web y las guías de Docs van en el paso siguiente.

## Por qué

La política publicada dice que lo de WhatsApp se procesa con IA «solo si diste ese permiso». Con la orden de Richard eso deja de ser cierto, y Apple y Google Play exigen que la política diga lo que se hace.

## Riesgo y consecuencias

Es texto. Lo peor que puede pasar es una frase inexacta en los dos idiomas. El dueño y el auditor de tiendas compararon cada frase con el código.

## Cómo se vuelve atrás

Se revierten los tres commits juntos y se publica por el tren. La política y el servidor van siempre juntos: revertir uno solo dejaría una promesa falsa.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad en español e inglés dice qué hace cada canal, qué datos de la cuenta recibe el proveedor, qué pasa con fotos y casos, cómo decir «no» y cómo pedir una persona.
Qué puede romper: cada frase es una promesa ante Apple, Google y el usuario; si cambia lo que se envía al proveedor, hay que cambiar la política en el mismo trabajo.
¿Puede esperar a la 1.0?: No, la política tiene que publicarse junto con el cambio del servidor.
