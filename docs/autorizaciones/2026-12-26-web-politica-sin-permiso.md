# Política de privacidad y chat de la web: el soporte no pide permiso de IA

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-sin-permiso-26dic)
Ordenó: Richard
Cita: «Elimina esa … de firma, de acepta, no acepta… Esto no es un permiso que se le pide a la gente. Esto es obligatorio… quita esa … de regla. Pensé que ya lo habías hecho.» (escrita por Richard en el chat de control de Gerencia el 26 dic 2026; la transmitió Gerencia textual).
Commit:

## Qué se cambia

Todos los países, en español y en inglés. Acompaña a `2026-12-26-camila-sin-permiso.md`.

- `apps/panel/src/sitio/legales.ts`, política de privacidad: la fecha, la sección 2 (cómo se procesan los mensajes de ayuda), la lista de proveedores, la línea de las capturas y la sección de WhatsApp. Ya no dice que los datos de la cuenta van al servicio de inteligencia artificial solo con un permiso dado en la app para WhatsApp, correo y web, ni que a quien dijo que no solo se le procesa lo que escribe en ese momento. Dice que en las apps sigue haciendo falta el permiso, cómo reconocemos a la persona en cada canal y qué datos contesta nuestro sistema sin enviarlos. Dice que en la web también vale confirmar el correo en el chat con el código, que el proveedor recibe además los datos de la cuenta, que revisamos conversaciones ya terminadas con ese servicio, y cómo pedir que no se usen los datos con IA (secciones 2, 7 y 8): escribirlo, caso con número, atención por personas.
- La sección 5 habla ahora de «proveedores de inteligencia artificial que actúan por cuenta de Divoox», en plural y sin marcas, y dice que también revisan conversaciones de ayuda, incluidas las que esperan respuesta, para mejorar la atención. La sección 2 dice que esa revisión la hace otro proveedor. Lo de China queda dicho del proveedor que prepara las respuestas y lee las fotos.
- La sección 2 dice además que ese otro proveedor puede consultar los datos de la cuenta necesarios y ayuda a preparar la respuesta, y que de lo escrito dentro de las apps solo ve lo que tenga permiso (condición del auditor de tiendas). Las secciones 2 y 8 ya no prometen que el pedido de no usar IA vale siempre «desde ese mismo mensaje»: vale desde ese mensaje cuando lo reconocemos y, si llega en un audio o de otra forma, desde que el equipo lo revisa y lo marca.
- `apps/panel/src/sitio/ChatSoporte.tsx`: se quitan el muro que ya no se usaba y el ajuste para dar o retirar el permiso. La línea con el enlace a Privacidad se queda y ahora nombra también los datos de la cuenta (`permisoIaPorPlataforma.ts`, versión `linea-2026-12-26`). «Prefiero que me atienda una persona» manda ese pedido y abre su caso, sin guardar un «no» ni borrar lo que la persona estaba escribiendo.
- `apps/panel/src/estilos.css`: se quitan los estilos de esas dos piezas.
- Pruebas: `legales.test.tsx` y `ChatSoporte.test.tsx`. Las dos pruebas del «no» y del ajuste se reescribieron para afirmar lo contrario; ninguna se saltó.

## Por qué

La política tiene que decir la verdad de lo que hace el servidor. Si el servidor cambia y la política no, engaña a quien la lee.

## Riesgo y consecuencias

- Es un texto legal público. Quien había dicho que no leía antes que sus datos de cuenta no iban a ese servicio por WhatsApp ni correo; ahora lee que sí. No se le manda un aviso aparte.
- La política y el servidor tienen que publicarse en el mismo tren: por separado, uno de los dos queda mintiendo.
- La línea del chat cambió: las dos capturas de Docs que la enseñan (`camila-permiso-web-es` y `-en`) se rehicieron con la web real.

## Cómo se vuelve atrás

Se revierte junto con el cambio de Camila, en el mismo tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad y la línea del chat dicen en los dos idiomas lo que hace el servidor, incluido cómo pedir que no se usen los datos con IA.
Qué puede romper: quien había dicho que no ahora lee otra cosa sin aviso aparte; y si la política y el servidor se publican por separado, uno de los dos queda diciendo algo falso.
¿Puede esperar a la 1.0?: No. Tiene que salir en el mismo tren que el cambio de Camila.
