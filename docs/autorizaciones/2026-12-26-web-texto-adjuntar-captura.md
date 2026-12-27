# El chat de la web sin ningún texto al adjuntar una captura

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-web-sin-boton-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web para quitar el texto de permiso y de asistente al adjuntar una captura en el chat de ayuda» (Richard, chat de Gerencia, 26 dic 2026, 22:53 UTC). Después, a la pregunta de Gerencia «¿Lo dejo o lo borro del todo?», sobre el texto corto que lo reemplazaba, respondió con el botón «Borrarlo todo», que decía: «La persona adjunta su captura y no ve ningún texto. Lo legal queda solo en la política de privacidad» (26 dic 2026, entre las 22:56 y las 23:10 UTC).
Commit: 7f8295aacb72225abd096ee07c29991571d1ed07, 4ccac6766aeaf94e3fced4c369da89ffdd74f558, f482cc0c4a28d6b8e5f59427d5e4f9ae42828995, 250670a5cdc1c64274f02531559dc5ef532ec87e, 940ccf3f47bb2a08b9a9381ace762af0161b2f2d, 1529f646377d7ac0d85d6f2e36f3aaadc7b4fe06

## Qué se cambia

Todos los países, en español y en inglés. Solo el chat de ayuda de la web.

- Antes, debajo de «Subir desde archivos» y «Tomar foto»: «Solo la ve el equipo de Divoox y, si diste tu permiso de IA, también nuestra asistente. Se borra a los 90 días.»
- Antes, encima de los botones: «Antes de adjuntarla, tapa cualquier contraseña o número de tarjeta.»
- Ahora: ninguno de los dos. Quedan el título, los botones y «Cancelar».
- Los dos primeros commits habían cambiado el primer texto por otro más corto; los dos siguientes lo borran, y los dos últimos borran el aviso y su estilo. La suma en `ChatSoporte.tsx` es de dos líneas menos.
- El consejo de tapar contraseñas y tarjetas no se pierde: ya está en la guía pública «Habla con soporte», en los dos idiomas.

## Por qué

La web ya no pide ese permiso, y Richard decidió que ahí no salga ningún texto. La política de privacidad sigue diciendo, en los dos idiomas, que la captura la ve el equipo, que la procesa un proveedor externo de inteligencia artificial y que se borra a los 90 días (comprobado antes de borrar).

## Riesgo y consecuencias

- Solo texto: no cambia qué se guarda, quién lo ve ni cuándo se borra.
- Alguien puede mandar una captura con una clave o una tarjeta a la vista, porque la pantalla ya no lo avisa.
- Driver no cambia: Android conserva su texto y el iPhone el suyo.

## Cómo se vuelve atrás

Revertir los seis commits: vuelven los dos textos. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: al adjuntar una captura en la web se ven solo el título, los botones y «Cancelar», como eligió Richard; lo legal queda en la política y el consejo de tapar claves, en la guía.
Qué puede romper: alguien puede mandar una captura con una clave o una tarjeta a la vista porque la pantalla ya no lo avisa; la guía se queda sin las dos imágenes de ese paso hasta reponerlas con la web en vivo.
¿Puede esperar a la 1.0?: No. Richard eligió «Borrarlo todo».

## Aprobación de Gerencia

APROBADO el paquete de la web de Camila: chat sin botón de pedir persona, captura sin ningún texto, renglón de la política sobre el permiso en iPhone, sus guías, y el arreglo de "No usé mis datos". Commit 9245fdd7f1443b186f0b01cf963cde6cc6180176. Lo aprueba Gerencia (sesión de control) el 26 dic 2026, con base en: las dos frases de Richard para web y sus respuestas "Borrarlo todo" y "Autorizo"; lectura del cambio completo de código y de la política palabra por palabra; APROBADO del revisor de calidad; verify 52028082812 en verde, 24 de 24. El arreglo de la frase en pasado lo cubre Gerencia, no una frase nueva de Richard.
