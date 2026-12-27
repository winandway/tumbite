# El anuncio de la portada no tapa el chat de soporte

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-web-anuncio-chat-26dic)
Ordenó: Richard
Cita: a la pregunta de Gerencia, con botón, «¿Autorizas romper el congelamiento de web (anuncio sobre el chat) y de camila (mudar mensajes)?», Richard respondió «Autorizo las dos» (27 dic 2026, 01:56 UTC). Lo que se le explicó de este punto: «si el chat está abierto, el anuncio espera a que la persona lo cierre». Cubre solo eso.
Commit: b1472395db2ac14c46c5f74b1f7c0110ceebd89a, 644a2e938f2a0804bdc6711d949c7a8ee3ac110b

## Qué se cambia

Todos los países, en español y en inglés. Solo la portada y el chat de ayuda de la web; las apps no se tocan.

- Si la persona abrió el chat en esta carga de la página, el anuncio de la portada no sale. Al cerrar el chat tampoco salta: queda para la próxima carga.
- Si no llegó a verse, no cuenta: ni en el navegador ni en el alcance.
- Con el anuncio puesto, la burbuja del chat queda a la vista encima del fondo oscuro. El primer toque abre el chat y quita el anuncio, que queda como visto y no como cerrado para siempre.
- Archivos: `chatAbierto.ts` (nuevo), `AnuncioInternoWeb.tsx`, `ChatSoporte.tsx` y un número en `portada.css`.

## Por qué

En divoox.com el anuncio salía encima del chat ya abierto y lo tapaba entero, en computadora y en celular. Quien estaba pidiendo ayuda no podía leer ni escribir.

## Riesgo y consecuencias

- El anuncio se verá algo menos: quien abre el chat no lo ve en esa carga.
- La espera es hasta la próxima carga de la página, no hasta el momento en que se cierra el chat. Es más prudente que lo que se le explicó a Richard; lo pidió así Gerencia.
- En pantallas muy bajas, la burbuja puede quedar sobre la esquina del botón «Cerrar» del anuncio. La X, el botón rojo y tocar afuera siguen libres.
- No cambian los topes, la meta, el interruptor ni la fecha de fin del anuncio.

## Cómo se vuelve atrás

Revertir el commit del arreglo. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: quien pide ayuda en la web puede leer y escribir sin que el anuncio le tape el chat.
Qué puede romper: el anuncio se ve algo menos, y en algunos celulares la burbuja roza la esquina de «Cerrar».
¿Puede esperar a la 1.0?: No. Es un fallo en vivo que tapa el soporte.
