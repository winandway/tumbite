# Web pública de Divoox · Página del recibo de viaje y política de privacidad

Módulo: web
Tipo: normal
Autor: sesión Recibo de viaje, rama fase-recibo-viaje-25dic
Ordenó: Richard
Cita: «arranca con el primer paso del recibo»
Commit:

## Qué se cambia

Se agrega una página pública nueva, `/receipt/<código>` y `/es/receipt/<código>` (`apps/panel/src/sitio/ReciboViaje.tsx` y su prueba), que muestra el recibo de un viaje con «Descargar PDF» e «Imprimir». No se toca la portada, el menú, el pie ni ninguna página que ya existía. En `apps/panel/src/sitio/legales.ts` se suman dos párrafos a la política de privacidad, en español e inglés, y cambia su fecha al 25 de diciembre de 2026: uno explica el enlace secreto del recibo (quién lo abre, qué muestra, cuánto dura) y el otro lo que Divoox Driver para Android avisa del teléfono para arreglar desconexiones. `legales.test.tsx` comprueba los dos párrafos y la fecha.

## Por qué

Los clientes piden un recibo al terminar el viaje y Richard ordenó construirlo el 25 de diciembre de 2026 («lo vamos a hacer», «arranca con el primer paso del recibo»). El recibo se entrega con un enlace que se abre sin cuenta: por eso necesita una página pública. Los dos párrafos de la política son condición del auditor de tiendas para dar el APTO de Google Play a Divoox y a Driver (dictamen del 25 de diciembre de 2026): sin ellos, las versiones nuevas de las dos apps no se pueden subir.

## Riesgo y consecuencias

La página nueva vive en su propia ruta y no comparte estado con las demás; si fallara, se rompería solo el enlace del recibo, no la portada ni los paneles. Lleva `noindex` y no muestra correo ni teléfono de nadie. El cambio de la política afecta a todos los países: un texto legal mal escrito expone a la empresa, y la fecha la comprueban otras pruebas (el correo de Camila y la ayuda interna), que se corrieron. No toca dinero.

## Cómo se vuelve atrás

Revertir el commit del recibo de esta rama por el tren: la ruta `/receipt` deja de existir y la política vuelve a su texto del 23 de diciembre. Tarda lo que tarda un tren (alrededor de una hora). Los enlaces ya entregados dejarían de abrir.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
