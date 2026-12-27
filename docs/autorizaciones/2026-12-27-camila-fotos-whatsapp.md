# Camila y soporte · La foto que llega por WhatsApp no es un documento

Módulo: camila
Tipo: normal
Autor: sesión de arquitectura de Camila (rama fase-camila-foto-no-es-documento-27dic)
Ordenó: Richard
Cita: «Autorizo» — Richard tocó ese botón el 27 de diciembre de 2026 a las 04:12 UTC (26 de diciembre, 23:12 en Michigan), en el chat de control de Gerencia, que lo pasó a esta sesión. La pregunta completa decía: «¿Autorizas romper el congelamiento de camila para arreglar su respuesta a las fotos de WhatsApp?».
Commit: f88ba97d9ec427997e3621037d32db9f07b0a0ba

Alcance: solo la respuesta de Camila a las fotos y los archivos de WhatsApp. No cubre el cierre solo de los casos, ni su reapertura, ni nada más.

## Qué se cambia

Las reglas de Camila dejan de leer como palabras de la persona la nota que el servidor guarda en lugar de un archivo («(mandó una foto)»). A un archivo sin texto lo contesta el código, nunca el modelo: Camila no comenta una imagen que no le llega. Si la persona ya contó un problema, la foto se suma a él y se abre su caso sin volver a preguntar; si no, dice que no la puede abrir y pregunta en una línea qué dice la pantalla. Varias fotos seguidas reciben una respuesta. El superadmin puede abrir la foto desde la conversación. Archivos: `camila/marcasArchivo.ts` (nuevo), `camila/cerebro.ts`, `camila/formulario.ts`, `camila/rafaga.ts`, `camila/problemas.ts`, `soporteMedios.ts` (nuevo), `whatsappEntrante.ts`, `rutas/camila.ts`, `rutas/permisosGerente.ts`, `SuperCamila.tsx`, `ArchivoSoporte.tsx` (nuevo), `agente/Soporte.tsx`, `rutasAdmin.ts`. Todos los países. Sin tablas ni columnas nuevas.

## Por qué

A quien manda la captura de un fallo se le contesta «Ya tengo tus documentos» y su problema queda sin atender.

## Riesgo y consecuencias

Riesgo medio: toca el orden en que Camila decide su respuesta en WhatsApp. Abre un caso más por cada persona que cuenta un problema y manda una foto, así que el equipo verá más casos; nunca dos abiertos a la vez para la misma persona. La foto se abre en el superadmin por una ruta nueva de solo lectura, con el permiso que ya hace falta para leer la conversación.

Si a la persona le falta un papel, la foto sigue abriendo el camino de documentos como hoy, salvo que venga contando otro problema o haya preguntado otra cosa junto con la foto. Una cédula mandada fuera del camino de documentos queda en la conversación y la puede abrir quien ya puede leer ese hilo; hoy no se anota quién la abrió.

Límites conocidos: quien escribe «te mando la foto del error» sin que le falte un papel sigue recibiendo la respuesta de documentos. Camila no ve las imágenes.

## Cómo se vuelve atrás

Revertir el cambio por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: quien manda una captura por WhatsApp ya no recibe «Ya tengo tus documentos» en lugar de ayuda. Si ya contó su problema, la foto se suma y se abre su caso; si no, Camila dice que no la puede abrir y pregunta qué dice la pantalla. Varias fotos seguidas reciben una respuesta, quien debe un papel sigue en documentos y el equipo puede abrir el archivo desde la conversación.
Qué puede romper: Camila distingue por palabras. Puede pedir el papel a quien preguntaba otra cosa, o abrir un caso a quien sí estaba mandando el documento. Habrá más casos para el equipo. Quien puede leer el hilo puede abrir la foto, incluida una cédula mandada fuera del formulario, y no queda anotado quién la abrió.
¿Puede esperar a la 1.0?: No. Hoy hay personas con un problema contado que reciben una respuesta que no tiene que ver y se quedan sin atender.
