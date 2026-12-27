# Camila y soporte · La foto que llega por WhatsApp no es un documento

Módulo: camila
Tipo: normal
Autor: sesión de arquitectura de Camila (rama fase-camila-foto-no-es-documento-27dic)
Ordenó: Richard
Cita: «Autorizo» — Richard tocó ese botón el 27 de diciembre de 2026 a las 04:12 UTC (26 de diciembre, 23:12 en Michigan), en el chat de control de Gerencia, que lo pasó a esta sesión. La pregunta completa decía: «¿Autorizas romper el congelamiento de camila para arreglar su respuesta a las fotos de WhatsApp?».
Commit:

Alcance: solo la respuesta de Camila a las fotos y los archivos de WhatsApp. No cubre el cierre solo de los casos, ni su reapertura, ni nada más.

## Qué se cambia

Las reglas de Camila dejan de leer como palabras de la persona la nota que el servidor guarda en lugar de un archivo («(mandó una foto)»). Con solo un archivo, Camila sigue con el problema que la persona contaba; si no puede ver la imagen lo dice y pregunta en una línea qué dice la pantalla; si ya lo contó, abre el caso sin volver a preguntar. Varias fotos seguidas reciben una respuesta. El superadmin puede abrir la foto desde la conversación. Archivos: `camila/marcasArchivo.ts` (nuevo), `camila/cerebro.ts`, `camila/formulario.ts`, `camila/rafaga.ts`, `camila/problemas.ts`, `soporteMedios.ts` (nuevo), `whatsappEntrante.ts`, `rutas/camila.ts`, `rutas/permisosGerente.ts`, `SuperCamila.tsx`, `ArchivoSoporte.tsx` (nuevo), `agente/Soporte.tsx`, `rutasAdmin.ts`. Todos los países. Sin tablas ni columnas nuevas.

## Por qué

A quien manda la captura de un fallo se le contesta «Ya tengo tus documentos» y su problema queda sin atender.

## Riesgo y consecuencias

Riesgo medio: toca el orden en que Camila decide su respuesta en WhatsApp. Con solo un archivo se consulta al modelo si la persona venía contando algo, lo que suma una consulta en esos casos, dentro del tope diario que ya existe. La foto se abre en el superadmin por una ruta nueva de solo lectura, con el permiso que ya hace falta para leer la conversación.

Límites conocidos: quien escribe «te mando la foto del error» sin que le falte un papel sigue recibiendo la respuesta de documentos. Camila no ve las imágenes.

## Cómo se vuelve atrás

Revertir el cambio por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
