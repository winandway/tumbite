# La web, segunda vuelta: el pin vuelve del lugar bloqueado

Módulo: web
Tipo: emergencia
Autor: desarrollador (sesión fase-stripe-cuba-buscador-27dic)
Ordenó: Richard
Cita: «ya, pero volando» (Richard, por la sesión de control de Gerencia, 26 dic 2026, noche, al pasar el tercer correo de Stripe).
Commit: 64f09f7d814a7caa84c206626f5b9ea5777161cf

## Qué se cambia

Todos los países. Sigue a `2026-12-26-web-lugares-sancionados.md`. En el mapa de Google de la web el pin se quedaba sobre el lugar bloqueado, aunque no se guardaba. Ahora vuelve cada vez al último punto bueno. Con prueba vista en rojo.

## Por qué

Stripe pidió por tercera vez quitar Cuba: en «Deliver to» todavía se podía elegir. Si no se resuelve, puede cerrar la cuenta de cobros.

## Riesgo y consecuencias

Un lugar permitido con un nombre parecido podría rechazarse por error. Las pruebas cubren los conocidos («Cuba, MO», «Little Havana», «Calle Cuba, Caracas») y las ciudades vecinas de cada frontera. No toca dinero ni datos guardados.

Límites conocidos, aceptados por Gerencia el 26 dic 2026:

- Sin punto en el mapa todavía pasan «C u b a», con espacios, y «Calle 23 La Habana 10400», sin país ni coma. Con punto se rechazan.
- El barrio Cuba de Pereira (Colombia), escrito como última parte, se rechaza aunque el punto esté en Pereira. Se deja así mientras Stripe revisa; se arregla antes de abrir Pereira.
- El bloqueo por conexión del 16 de diciembre alcanza también a las rutas de emergencia. Se queda como está: en esos lugares no hay servicio y la llamada de emergencia la hace el teléfono.

Conteos en producción que corrió control: 0 direcciones de clientes y 0 viajes en Cuba, en la base principal. No se corrieron las bases por estado ni otras tablas.

## Cómo se vuelve atrás

Revertir el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: el revisor de calidad, dueño del módulo, el 26 dic 2026.

- **Qué gana:** la portada, la casilla de dirección y el mapa dejan de aceptar lugares sancionados, que es lo que Stripe reclama.
- **Qué puede romper:** rechazar una calle o un pueblo permitido con nombre parecido (Crimea, Donetsk, La Habana sin punto).
- **¿Puede esperar a la 1.0?:** No. Está en riesgo la cuenta de cobros.

Visto: APROBADO sobre b8629560b3e (primer empuje) y sobre 64f09f7d814 (segundo empuje).
