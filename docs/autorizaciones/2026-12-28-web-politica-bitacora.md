# Web pública de Divoox · la política de privacidad cuenta la bitácora de cortes de Divoox Driver

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-politica-bitacora-28dic)
Ordenó: Richard
Cita: «Autorizo» a «¿Autorizas romper el congelamiento de web para agregar a la política de privacidad un párrafo que diga que Divoox Driver guarda un registro de cortes (marca y modelo del teléfono, pantalla, red, batería y por qué se cerró la app), sin ubicación, solo para encontrar fallos?» — pregunta con botón que Gerencia le puso a Richard el 28 de diciembre de 2026, y su toque, pasados a esta sesión por Gerencia. Alcance: solo ese párrafo.
Commit: 738352d8759 (versión 1) y 02c82f90a1b (versión 2, el que se firma)

## Qué se cambia

Un párrafo al final de «Datos técnicos» (sección 2) de la política de privacidad, en `apps/panel/src/sitio/legales.ts`, en español e inglés, tal como lo redactó el auditor de tiendas, sin cambiar una palabra. La fecha de la política pasa al 28 de diciembre de 2026 y su prueba se pone al día. Ningún otro texto legal ni de la web cambia. Ninguna pantalla nueva ni nada que aceptar.

Versión 2 del párrafo: nombra todo lo que guardan las tablas del commit 6bedcde8d06; mismo párrafo y mismo fin autorizados. La página no pinta listas, así que va como ocho párrafos seguidos después de «Datos técnicos», con las palabras del auditor. Una sola frase cambia por orden de Gerencia: «Se borra después de 90 días, y también cuando borras tu cuenta.». El tope diario de la purga (5.000 filas por tabla y por pasada) se vigila con los primeros datos: si entran más, se sube antes de que la frase deje de ser cierta.

## Por qué

La versión de Divoox Driver que sale guarda una bitácora de cortes ligada a la cuenta. El párrafo de «Datos técnicos» no nombraba la pantalla, el reposo, la red, el nivel de batería, la exención de batería, el motivo de cierre ni los envíos. El auditor de tiendas puso como condición que la política lo diga antes de subir la versión.

Las dos condiciones del auditor, comprobadas en el código antes de este cambio:

- Borrar la cuenta borra la bitácora: `apps/servidor/src/borrarCuenta.ts`, líneas 599 y 600, borra las filas de `ubicacion_cortes` y `conexion_sesiones` del usuario.
- No lleva ubicación ni texto libre: las dos tablas no tienen columna de coordenadas, y en el servidor de `fase-servidor-bitacora-28dic` la muerte del proceso guarda solo razón (nombre de código), importancia y hora. La app descarta la descripción de Android antes de enviar (`fase-driver-version1-app-28dic`). En la rama `fase-driver-rastreo-nativo-28dic` el servidor viejo todavía recibe ese texto: esa versión del servidor no debe publicarse.

## Riesgo y consecuencias

Es solo texto. Si la política se publica y la versión de Driver no sale, la política cuenta algo que todavía no ocurre; no daña a nadie. Si se publicara el servidor viejo de la bitácora, la frase «de una lista fija» dejaría de ser cierta.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos que deshacer.

## Respuesta del dueño

Pregunta con botón que Gerencia le puso a Richard el 28 de diciembre de 2026, y su toque:

- Pregunta: «¿Autorizas romper el congelamiento de web para agregar a la política de privacidad un párrafo que diga que Divoox Driver guarda un registro de cortes (marca y modelo del teléfono, pantalla, red, batería y por qué se cerró la app), sin ubicación, solo para encontrar fallos?»
- Respuesta de Richard: «Autorizo»
- Alcance: solo ese párrafo.

Contesta: revisor-calidad
Qué gana: la política dice lo que Divoox Driver guarda en la bitácora de cortes, que es la condición del auditor para subir la versión a la tienda.
Qué puede romper: nada del funcionamiento, es solo texto; el riesgo es que la política deje de ser cierta si la app o el servidor guardan algo distinto, o si la purga no alcanza a borrar a los 90 días.
¿Puede esperar a la 1.0?: no, sin el párrafo no puede salir la versión de Driver con la bitácora, que es un arreglo para encontrar por qué se corta la app.

- Versión 2, ajuste de Gerencia (28 dic 2026): el punto del cierre nombra también «el código de salida», para que no quede ninguna columna sin nombrar. Los ocho párrafos seguidos son forma, no alcance: mismo texto, mismo tema y mismo fin autorizados.
- Vigilancia de los 90 días: si las filas que entran al día se acercan a cinco mil por tabla, se sube el tope de la purga antes de que la frase deje de ser cierta.
