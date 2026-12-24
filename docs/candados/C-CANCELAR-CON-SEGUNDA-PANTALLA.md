# C-CANCELAR-CON-SEGUNDA-PANTALLA — cancelar un pedido en Merchant nunca es un solo toque

- **Alcance:** todos los países · Merchant (Android, iPhone y web).
- **Qué pasaba (24 dic 2026, Richard, prueba en un teléfono real):** no encontraba dónde cancelar un pedido; estaba solo dentro de los tres puntos, y la confirmación era el aviso del sistema.
- **Lo que pidió:** el botón de cancelar a la vista pero pequeño y gris, para que nadie lo toque sin querer; y una segunda pantalla que pregunte «¿seguro que quieres cancelar este pedido?», con el botón grande para aceptar el pedido, cancelar de verdad debajo y una X arriba para cerrarla.
- **Qué se hizo:**
  - `apps/restaurante/src/Inicio.tsx`: enlace gris «Cancelar pedido» debajo de «Aceptar pedido». Tocarlo (o la opción de los tres puntos) solo abre la segunda pantalla.
  - `apps/restaurante/src/ConfirmarCancelar.tsx`: la segunda pantalla. En un pedido nuevo el botón grande lo acepta con el tiempo elegido; en uno ya aceptado dice «Seguir con el pedido». Solo «Sí, cancelar el pedido» llama al servidor.
  - Un pedido ya listo sigue yendo a soporte (C-CANCELAR-LISTO).
- **Cómo comprobar:** `npx vitest run apps/restaurante/src/cancelarConSegundaPantalla.test.ts` (en rojo sin el cambio).
- **Qué NO tocar:** no volver a cancelar con un toque ni poner el botón de cancelar grande o en rojo en la tarjeta.
