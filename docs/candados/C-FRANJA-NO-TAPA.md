## C-FRANJA-NO-TAPA — la franja «Abrir en la app» se esconde mientras hay una ventana abierta (30 nov 2026, hallado en el recorrido completo) — todos los países · web en Android

- **Qué se rompió:** la franja de C-ENLACES-ABREN-APP queda fija arriba en el navegador de Android. Las ventanas de la app web (selector «¿Dónde vives?», hojas, avisos) también se dibujan fijas arriba: la franja les tapaba el botón de volver o cerrar. Una persona en Android no podía salir del selector; el recorrido completo de un pedido se trababa ahí 15 minutos (es y en).
- **Qué se hizo:** `apps/panel/public/abrir-app.js` vigila las ventanas abiertas (`aria-modal="true"`, como las dibuja la app web) y esconde la franja (y su espacio) mientras haya una; al cerrarla vuelve.
- **Prueba (rojo comprobado sin el cambio):** `apps/panel/src/franjaNoTapa.test.ts`.
- **Qué NO tocar:** no volver a poner la franja encima de una ventana; si se cambia su posición, que nunca tape el encabezado de una pantalla.
