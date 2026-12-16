## C-CARRITO-INVITADO (4 nov 2026, Richard grabando el video para Apple). Todos los países.

- **Qué se rompía y cómo se veía:** sin cuenta, el carrito quedaba guardado en el teléfono: al cerrar y abrir la app salía «Tienes $18.00 en tu carrito sin pagar», y como el carrito es de la cuenta (C-MIRAR-SIN-CUENTA) no se podía vaciar sin entrar. Para grabar de nuevo había que borrar y reinstalar la app. Además, al crear la cuenta desde el carrito se perdían los platos elegidos: la llave del carrito cambiaba de «anonimo» a la cuenta y se leía el carrito vacío de la cuenta nueva.
- **Arreglo:** apps/cliente/src/carritoGuardado.ts (`llaveCarrito`, `carritoAlEntrar`, `LLAVE_CARRITO_INVITADO`) y apps/cliente/src/carrito.tsx. Sin cuenta no hay llave: el carrito vive en memoria y, al abrir, se borra lo que quedó guardado como invitado. Al entrar o crear la cuenta, lo elegido sin cuenta pasa a la cuenta. Con cuenta se guarda como siempre; al cerrar sesión queda guardado en la cuenta y la pantalla arranca vacía.
- **Prueba (comprobada en rojo el 4 nov):** apps/servidor/src/carritoInvitado.test.ts.
- **Qué NO tocar:** no volver a guardar el carrito del invitado en el teléfono.
