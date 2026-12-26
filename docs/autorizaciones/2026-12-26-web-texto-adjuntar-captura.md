# El texto de «Adjuntar captura» del chat de la web, sin permiso ni asistente

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-web-sin-boton-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web para quitar el texto de permiso y de asistente al adjuntar una captura en el chat de ayuda» (Richard, chat de Gerencia, 26 dic 2026, 22:53 UTC).
Commit: 7f8295aacb72225abd096ee07c29991571d1ed07, 4ccac6766aeaf94e3fced4c369da89ffdd74f558

## Qué se cambia

Todos los países, en español y en inglés. Solo el texto que sale debajo de «Subir desde archivos» y «Tomar foto» en el chat de ayuda de la web.

- Antes: «Solo la ve el equipo de Divoox y, si diste tu permiso de IA, también nuestra asistente. Se borra a los 90 días.»
- Ahora: «La ve el equipo de Divoox y la procesa un proveedor externo para responderte. En Divoox se borra a los 90 días.»
- A quien pidió que no usen sus datos: «La ve el equipo de Divoox. En Divoox se borra a los 90 días.»

Son los mismos textos de Driver para Android; no se escribió ninguno nuevo. El commit 7f8295aacb72225abd096ee07c29991571d1ed07 lleva solo la prueba, subida antes que el arreglo.

## Por qué

La web ya no pide ese permiso: el texto viejo decía que solo el equipo ve la captura si no se dio, y eso es falso. Se cambia en vez de borrarlo entero para que la persona sepa quién la ve y cuándo se borra.

## Riesgo y consecuencias

- Solo texto: no cambia qué se guarda, quién lo ve ni cuándo se borra.
- El iPhone conserva el suyo, porque allí sí se pide el permiso.

## Cómo se vuelve atrás

Revertir el commit: vuelve el texto anterior. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: al adjuntar una captura, el chat de la web deja de hablar de un permiso que ahí no se pide y de una asistente, y dice quién la ve, quién la procesa y cuándo se borra.
Qué puede romper: solo cambia texto; quien abra la web dentro de la app de iPhone sin permiso lee que la procesa un proveedor aunque su captura no se envíe.
¿Puede esperar a la 1.0?: No. Richard autorizó romper el congelamiento de web para quitar este texto, que en la web ya no dice la verdad.
