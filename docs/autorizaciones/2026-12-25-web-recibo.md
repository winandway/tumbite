# Web pública de Divoox · Página del recibo de viaje y política de privacidad

Módulo: web
Tipo: normal
Autor: sesión Recibo de viaje, rama fase-recibo-viaje-25dic
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web» (Richard lo escribió él mismo en el chat de Gerencia el 26 dic 2026, hacia las 03:56 UTC; la orden de construir fue «arranca con el primer paso del recibo»)
Commit:

## Qué se cambia

Se agrega una página pública nueva, `/receipt/<código>` y `/es/receipt/<código>` (`apps/panel/src/sitio/ReciboViaje.tsx` y su prueba), que muestra el recibo de un viaje con «Descargar PDF» e «Imprimir». Si la carga falla, dice «No pudimos cargar el recibo» y ofrece «Intentar de nuevo», sin texto técnico. No se toca la portada, el menú, el pie ni ninguna página que ya existía. En `apps/panel/src/sitio/legales.ts` se suma UN párrafo a la política de privacidad, en español e inglés: explica el enlace secreto del recibo (quién lo abre, qué muestra, cuánto dura). `legales.test.tsx` lo comprueba. El párrafo del estado del teléfono en Driver ya entró a main por otra rama (papel `2026-12-25-web-privacidad-driver.md`) y aquí no se repite. La página pone además `<meta name="referrer" content="no-referrer">` mientras está abierta. Fuera del módulo, `apps/servidor/src/seguridad.ts` guarda la lista única de páginas con enlace secreto (ticket, viaje compartido, recibo, entrega, contrato): no se miden con el píxel de Meta y responden `Referrer-Policy: strict-origin` (solo viaja el origen; lo mismo las páginas con el código después del «?», candado C-ENLACE-SECRETO-NO-SALE), para que el enlace secreto no llegue a Meta ni viaje como referente a la portada (dos hallazgos del dueño, cada uno con su prueba vista en rojo).

## Por qué

Los clientes piden un recibo al terminar el viaje y Richard ordenó construirlo el 25 de diciembre de 2026 («lo vamos a hacer», «arranca con el primer paso del recibo»). El recibo se entrega con un enlace que se abre sin cuenta: por eso necesita una página pública. El párrafo de la política es condición del auditor de tiendas para dar el APTO de Google Play a Divoox y a Driver (dictamen del 25 de diciembre de 2026): sin él, las versiones nuevas de las dos apps con el recibo no se pueden subir.

## Riesgo y consecuencias

La página nueva vive en su propia ruta y no comparte estado con las demás; si fallara, se rompería solo el enlace del recibo, no la portada ni los paneles. Lleva `noindex` y no muestra correo ni teléfono de nadie. El cambio de la política afecta a todos los países: un texto legal mal escrito expone a la empresa, y la fecha la comprueban otras pruebas (el correo de Camila y la ayuda interna), que se corrieron. No toca dinero.

## Cómo se vuelve atrás

Revertir el commit del recibo de esta rama por el tren: la ruta `/receipt` deja de existir y la política vuelve a su texto del 23 de diciembre. Tarda lo que tarda un tren (alrededor de una hora). Los enlaces ya entregados dejarían de abrir.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: El pasajero abre su recibo sin cuenta, puede reintentar si la carga falla y la política de privacidad explica el enlace del recibo, que el auditor de tiendas pide para el APTO.
Qué puede romper: APTO en lo técnico (25 dic, sobre 3caff685a5b): el recibo y las páginas con código en la ruta o después del «?» ya no se miden y solo dejan viajar el origen. Queda aparte, fuera de este módulo y ya presente en producción, que /driver/?invitacion= (invitación de líder) sí carga el píxel; se corrige en el servidor. Si la página nueva fallara, solo se rompe el enlace del recibo.
¿Puede esperar a la 1.0?: Sí: el recibo es una función nueva y no arregla nada roto para usuarios ni dinero hoy; solo entra con la frase de Richard. El arreglo de privacidad no debe esperar y va en su propia rama, sin el recibo.
