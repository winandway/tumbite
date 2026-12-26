# Chat de la web sin el botón «Prefiero que me atienda una persona»

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-web-sin-boton-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web para quitar el botón de pedir una persona del chat de ayuda» (Richard, chat de Gerencia, 26 dic 2026, 19:06 UTC).
Commit: cc0a33a0aa26a2287ceef3ffa906a2b501a145f3, cceaaef4c5dd446c7d98fbb473b8d275e1623b06

## Qué se cambia

Todos los países, en español y en inglés. Sale de la punta de `fase-camila-android-sin-permiso-26dic`, que quita el mismo botón en Driver para Android, y va después de ella.

Solo eso, que es lo que autoriza la frase. El texto de «Adjuntar captura» de la web va aparte, con su propia frase y su propio papel (`2026-12-26-web-texto-adjuntar-captura.md`).

- `ChatSoporte.tsx`: debajo de la casilla queda solo la línea con «Privacidad». Fuera el botón y el envío especial que hacía.
- `legales.ts`: la política deja de nombrar el botón. Todo lo demás de la política queda igual.
- Fuera del módulo: la guía pública «Habla con soporte», los textos compartidos del botón, el recorrido y las capturas que lo enseñaban.

El texto de la línea y su versión no cambian. El servidor no cambia: pedir una persona con palabras abre el caso `pide_persona`, como hoy.

## Por qué

Para que la web quede igual que Driver para Android: la persona escribe y se le contesta. Es la ampliación que pasó Gerencia el 26 dic 2026.

## Riesgo y consecuencias

- Quien quiere una persona ya no ve un botón: tiene que escribirlo. La guía pública y Camila lo explican.
- La guía «Habla con soporte» queda sin la captura de la línea en la web hasta rehacerla sin el botón. Conserva las otras del chat de la web.
- Una página vieja abierta que todavía tenga el botón sigue funcionando: manda un mensaje normal y abre el caso.
- Sin pruebas corridas en esta máquina: las corre la nube.

## Cómo se vuelve atrás

Revertir el commit de esta rama: vuelven el botón, sus textos y sus capturas. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: en el chat de la web queda solo la línea con «Privacidad», igual que en Driver para Android, y la política y la guía dejan de nombrar el botón.
Qué puede romper: quien quiere una persona tiene que escribirlo; si el chat, la política y la guía se publican por separado, alguno queda nombrando un botón que no existe; y la guía queda sin la captura de la línea hasta rehacerla.
¿Puede esperar a la 1.0?: No. Richard autorizó romper el congelamiento de web para quitar este botón.
