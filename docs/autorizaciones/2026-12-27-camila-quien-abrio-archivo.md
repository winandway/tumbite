# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó: Richard (27 dic 2026, hacia las 21:25 UTC; pasada por Gerencia)
Cita: «Autorizo» a la pregunta: «¿Autorizas romper el congelamiento de camila para anotar quién del equipo abrió una foto o archivo de una conversación, y cuándo?»
Commit: 4d91b0f4574099f3f5a1bb1c74c1ff96b0b147cb

## Qué se cambia

Cuando alguien del equipo o un Gerente abre una foto, un audio, un video o un documento de una conversación de soporte, queda anotado quién fue, cuándo y de qué mensaje. Nunca se guarda el archivo ni su contenido.

- Se anota solo si el archivo se entregó. Un intento negado, o un archivo que WhatsApp ya no tiene, no cuenta.
- Abrir el mismo archivo varias veces en media hora deja una sola línea.
- Si no se puede anotar, no se muestra: la misma regla que ya rige para las fotos de los pedidos.
- Se ve donde ya se ven los demás accesos del equipo, con el nombre también si fue un Gerente. Se borra a los 90 días, como los demás.

La persona de la conversación no ve ni acepta nada.

Archivos: `soporteMedios.ts`, `aperturaArchivo.ts` (nuevo), `rutas/camila.ts`, `rutas/camilaFallos.ts`, `rutas/permisosGerente.ts`, `rutas/equipoInterno.ts` y `apps/panel/src/panel/equipo/textos.ts`. Sin tablas ni columnas nuevas: usa `accesos_sensibles`. No toca `accesoInterno.ts`, del que depende billetera.

## Por qué

No había forma de saber quién del equipo había visto el papel o la foto que una persona mandó.

## Riesgo y consecuencias

Riesgo medio. Escribe como mucho una línea por persona, archivo y media hora. Si la base no deja escribir, el archivo no abre y se pide intentar de nuevo.

## Cómo se vuelve atrás

Revertir este cambio por el tren. Las líneas ya anotadas se borran solas a los 90 días.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: queda registrado quién del equipo abrió un archivo de una conversación de Camila, cuándo y de qué mensaje, sin guardar el archivo ni datos de la persona.
Qué puede romper: si la base no deja escribir, el archivo no abre hasta que se pueda anotar. Las capturas que el panel carga solas cuentan como vistas.
¿Puede esperar a la 1.0?: No. Hoy no hay forma de saber quién vio el papel o la foto de una persona.

Nota del revisor (27 dic): aprobado. La anotación va en una pieza aparte y no en accesoInterno.ts, del que depende billetera. Lo considero correcto: billetera no cambia en nada, solo se escribe en el mismo registro, y queda declarado en este papel y en el candado. El costo es que la regla de anotar queda repetida en dos sitios; conviene juntarla cuando haya permiso para billetera. Fuera de este cambio quedan las capturas de tickets y de casos de soporte, que siguen sin anotarse. No visto en la nube ni en producción.
