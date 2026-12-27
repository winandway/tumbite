# Autorización para tocar la web: términos y viaje compartido, primero el número de emergencias

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-web-911-primero-27dic)
Ordenó: Richard (27 dic 2026, 01:16 UTC, en su sesión de Gerencia)
Cita: pregunta de Gerencia: «¿Autorizas romper el congelamiento de web: términos y viaje compartido, primero el 911?». Respuesta de Richard: «Autorizo». La comprobó Gerencia en esa sesión y se la pasó al autor; el autor no la vio por su cuenta.
Commit: a2b19e8b68648ab3388ef9caebd2577f24a205e7

## Qué se cambia

Todos los países, en español y en inglés. Nada más del módulo web.

- `apps/panel/src/sitio/ViajeCompartido.tsx`, función `seguridad` (más el campo `pais` en el tipo y una importación): marca al instante el número de emergencias del país del viaje; el aviso al equipo sale después, en segundo plano, y la ubicación, si llega, se suma al mismo caso.
- `apps/panel/src/sitio/legales.ts`: sección 13 nueva en los Términos de uso, un párrafo en la sección 6 de los Términos para repartidores y la fecha de los dos documentos. No se toca la política de privacidad ni lo que habla del código de inicio.
- Sus pruebas: `ViajeCompartido.test.tsx` y `legales.test.tsx`. Ninguna se quitó ni se saltó.

## Por qué

En peligro, la persona esperaba hasta 4 segundos por la ubicación y luego al servidor antes de que se abriera la llamada; con el permiso de ubicación sin contestar no se abría nunca, y sin red marcaba 911 en Colombia y Perú, donde no es el número. Los términos no decían a quién llamar primero. No se midió cuántas personas lo vivieron.

## Riesgo y consecuencias

- Mientras el servidor no entregue el país en `GET /datos/publico/viaje/:codigo`, la página marca 911 en todos los países. Antes, con red, marcaba el correcto. Por eso NO se publica sin ese campo.
- El primer aviso sale sin la ubicación de la persona; llega después en una segunda petición, que suma un toque al caso («tocó 2 veces»).
- Durante la llamada el teléfono puede quedarse sin datos: el aviso puede salir tarde o no salir. La llamada no depende de él.
- Es un texto legal público. No cambia la versión que acepta el conductor, así que nadie tiene que volver a aceptar.

## Cómo se vuelve atrás

Se revierte el commit citado arriba. No hay datos que deshacer. Tarda lo que tarda un tren.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
