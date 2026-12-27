# Autorización para tocar la web: términos y viaje compartido, primero el número de emergencias

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-web-911-primero-27dic)
Ordenó: Richard (27 dic 2026, 01:16 UTC, en su sesión de Gerencia)
Cita: pregunta de Gerencia: «¿Autorizas romper el congelamiento de web: términos y viaje compartido, primero el 911?». Respuesta de Richard: «Autorizo». La comprobó Gerencia en esa sesión y se la pasó al autor; el autor no la vio por su cuenta.
Commit: a2b19e8b68648ab3388ef9caebd2577f24a205e7, 17a53a36a3ed58d5c7ace7245f12e93e53c0f873, 81960d164c9401a7d29135beced0c99f6469b0f2, 39620142cba4d2badde129c66d6bfa88b3d58494

## Qué se cambia

Todos los países, en español y en inglés. Nada más del módulo web.

- `apps/panel/src/sitio/ViajeCompartido.tsx`, función `seguridad` y el texto bajo su botón, que Gerencia incluyó en «viaje compartido, primero el 911» (más el campo `pais` en el tipo y una importación): marca al instante el número de emergencias del país del viaje; el aviso al equipo sale después, en segundo plano, y la ubicación, si llega, va a la misma alerta por su propia ruta.
- `apps/panel/src/sitio/legales.ts`: sección 13 nueva en los Términos de uso, un párrafo en la sección 6 de los Términos para repartidores y la fecha de los dos documentos. No se toca la política de privacidad ni lo que habla del código de inicio.
- Sus pruebas: `ViajeCompartido.test.tsx` y `legales.test.tsx`. Ninguna se quitó ni se saltó.

- Fuera de este módulo: la nota de la guía pública del viaje para otra persona (`sitio/docs/viajeTercero.ts`, excluida del congelamiento).

Decisiones de Gerencia (27 dic 2026): aprobó palabra por palabra el texto de los dos documentos legales; la fecha es la del día en que salga; y `VERSION_TERMINOS` no se sube, porque el párrafo informa y no agrega obligaciones, cobros ni datos.

Firmado por Gerencia, 27 dic 2026 (se lo pasó al autor la sesión coordinadora): el texto para cuando el aviso falla, «No pudimos avisar a nuestro equipo. Si estás en peligro, llama al número de emergencias.» / «We couldn’t alert our team. If you’re in danger, call your emergency number.» (misma página). Antes decía «Avisamos al equipo» aunque el aviso no hubiera salido.

## Textos firmados por Gerencia (27 dic 2026), letra por letra

Punto 13 de los Términos de uso (`legales.ts`; el mismo párrafo va en la sección 6 de los Términos para repartidores):

- Español: «13. En una emergencia». «Si estás en peligro, llama primero al número de emergencias de tu país. Después, avísanos. Divoox no es un servicio de emergencias ni reemplaza a la policía, los bomberos o una ambulancia.»
- Inglés: «13. In an emergency». «If you’re in danger, call your country’s emergency number first. Then let us know. Divoox is not an emergency service and doesn’t replace the police, the fire department, or an ambulance.»

Texto bajo el botón (`ViajeCompartido.tsx`):

- Español: «Llama al número de emergencias. Después avisamos a nuestro equipo.»
- Inglés: «Calls emergency services. Then we alert our team.»

Texto del aviso fallido (`ViajeCompartido.tsx`):

- Español: «No pudimos avisar a nuestro equipo. Si estás en peligro, llama al número de emergencias.»
- Inglés: «We couldn’t alert our team. If you’re in danger, call your emergency number.»

## Por qué

En peligro, la persona esperaba hasta 4 segundos por la ubicación y luego al servidor antes de que se abriera la llamada; con el permiso de ubicación sin contestar no se abría nunca, y sin red marcaba 911 en Colombia y Perú, donde no es el número. Los términos no decían a quién llamar primero. No se midió cuántas personas lo vivieron.

## Riesgo y consecuencias

- Depende de `fase-emergencia-atencion-26dic`, que entra antes: el país del viaje y la ruta pública de la ubicación. Si el país no llega, la página usa la zona horaria del teléfono y, si no la conoce, 911: un teléfono con la hora de otro país marcaría el número equivocado.
- El primer aviso sale sin la ubicación de la persona; llega después, en una segunda petición a la misma alerta.
- Durante la llamada el teléfono puede quedarse sin datos: el aviso puede salir tarde o no salir. La llamada no depende de él.
- Es un texto legal público. No cambia la versión que acepta el conductor, así que nadie tiene que volver a aceptar.
- Cambian las referencias del candado visual `persona-tercero-enlace` (seis): se regeneran en la nube, en esta misma rama.

## Cómo se vuelve atrás

Se revierte el commit citado arriba. No hay datos que deshacer. Tarda lo que tarda un tren.

## Respuesta del dueño

Contesta: revisor-calidad, dueño del módulo web (27 dic 2026). Apruebo 422fd437515, leído, no corrido por mí.
Qué gana: en el viaje compartido, la persona en peligro llama al número de su país en el mismo toque, sin esperar la red, la ubicación ni nuestro servidor. La página ya no dice «Avisamos» si el aviso no llegó, y los términos dicen a quién llamar primero.
Qué puede romper: publicado sin fase-emergencia-atencion-26dic se pierde la ubicación de la persona, que hoy sí llega. Sin el país del viaje, un teléfono con la hora de otro país puede marcar otro número. Son textos legales públicos y cambian las referencias visuales de la página.
¿Puede esperar a la 1.0?: No. Hoy la llamada puede tardar o no abrirse nunca, y sin red marca 911 donde no es. Entra con la rama B o después, nunca antes, con verde en la nube.
