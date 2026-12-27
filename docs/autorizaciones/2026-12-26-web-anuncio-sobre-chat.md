# El anuncio de la portada no tapa el chat de soporte

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-web-anuncio-chat-26dic)
Ordenó: Richard
Cita: a la pregunta de Gerencia, con botón, «¿Autorizas romper el congelamiento de web (anuncio sobre el chat) y de camila (mudar mensajes)?», Richard respondió «Autorizo las dos» (27 dic 2026, 01:56 UTC). Lo que se le explicó de este punto: «si el chat está abierto, el anuncio espera a que la persona lo cierre». Cubre solo eso.
Commit: b1472395db2ac14c46c5f74b1f7c0110ceebd89a, 644a2e938f2a0804bdc6711d949c7a8ee3ac110b, 1eb06822edf78e94b0f15a3b931de0bb5c27fe26

De esos tres, el arreglo es 644a2e938f2. b1472395db2 son sus pruebas, escritas antes, y 1eb06822edf corrige una línea de una de ellas.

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

El revisor volvió a leer el 27 dic 2026 la línea corregida en 1eb06822edf y la aprobó: el producto no cambió desde su primer visto.

## Firma

Aprobado-por: Gerencia
Cambio: 1eb06822edf78e94b0f15a3b931de0bb5c27fe26
Leído el 27 dic 2026, 02:46 UTC. Cubre `chatAbierto.ts`, `AnuncioInternoWeb.tsx`, `ChatSoporte.tsx` y el número de `portada.css`, tal como están en ese commit.
La espera hasta la próxima carga queda aprobada por Gerencia, porque es más prudente que lo explicado a Richard.

## Cómo se comprobó

- **Verde:** en la nube, las ocho tandas de pruebas y la cobertura sobre 1eb06822edf (corrida 52045226901).
- **Rojo:** sin el arreglo fallaron cinco pruebas por lo que debían (corrida 52045346945, cancelada después de ver esa tanda). La sexta, la de las capas, falló ahí por un error de la propia prueba; ya corregida y con la capa de antes, falló por lo que debe: 1000 contra 60 (corrida 52047221257).
- **Pantallas:** los cuatro casos (computadora y celular, español e inglés) pasaron en verde sobre d2f3dadaddc, con el mismo producto (corrida 52042166414). No se vieron en rojo.
