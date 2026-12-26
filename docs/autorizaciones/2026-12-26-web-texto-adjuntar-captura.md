# El chat de la web sin texto de quién ve la captura al adjuntarla

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-web-sin-boton-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web para quitar el texto de permiso y de asistente al adjuntar una captura en el chat de ayuda» (Richard, chat de Gerencia, 26 dic 2026, 22:53 UTC). Después, a la pregunta de Gerencia «¿Lo dejo o lo borro del todo?», sobre el texto corto que lo reemplazaba, respondió con el botón «Borrarlo todo» (26 dic 2026, entre las 22:56 y las 23:10 UTC).
Commit: 7f8295aacb72225abd096ee07c29991571d1ed07, 4ccac6766aeaf94e3fced4c369da89ffdd74f558, f482cc0c4a28d6b8e5f59427d5e4f9ae42828995, 250670a5cdc1c64274f02531559dc5ef532ec87e

## Qué se cambia

Todos los países, en español y en inglés. Solo el chat de ayuda de la web.

- Antes, debajo de «Subir desde archivos» y «Tomar foto»: «Solo la ve el equipo de Divoox y, si diste tu permiso de IA, también nuestra asistente. Se borra a los 90 días.»
- Ahora: nada. La persona adjunta y no ve ese texto.
- Los dos primeros commits lo habían cambiado por otro más corto; los dos últimos lo borran. La suma de los cuatro en `ChatSoporte.tsx` es una línea menos.
- Se queda el aviso de tapar contraseñas y números de tarjeta: no habla de permiso ni de asistente, y ninguna de las dos respuestas lo nombra.

## Por qué

La web ya no pide ese permiso, y Richard decidió que ahí no salga ningún texto. La política de privacidad sigue diciendo, en los dos idiomas, que la captura la ve el equipo, que la procesa un proveedor externo de inteligencia artificial y que se borra a los 90 días (comprobado antes de borrar).

## Riesgo y consecuencias

- Solo texto: no cambia qué se guarda, quién lo ve ni cuándo se borra.
- Driver no cambia: Android conserva su texto y el iPhone el suyo.

## Cómo se vuelve atrás

Revertir los cuatro commits: vuelve el texto anterior. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: al adjuntar una captura ya no salen textos de permiso ni de asistente; queda el aviso de tapar contraseñas y tarjetas, y la política dice quién la ve, quién la procesa y cuándo se borra.
Qué puede romper: la persona ya no lee en ese momento quién ve su captura ni cuándo se borra; eso queda en la política y en las guías.
¿Puede esperar a la 1.0?: No. Richard respondió «Borrarlo todo».
