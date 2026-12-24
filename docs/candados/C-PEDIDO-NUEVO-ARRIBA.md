# C-PEDIDO-NUEVO-ARRIBA — el pedido nuevo es lo primero que se ve en Merchant

- **Alcance:** todos los países · Merchant (Android, iPhone y web).
- **Qué se rompió (24 dic 2026, Richard, prueba en un teléfono real):** llegó un pedido, sonó la alarma y en la pantalla no se veía. El pedido estaba debajo de la tarjeta del local, la cuenta de cobro, el saldo y los contadores; había que deslizar. Sus palabras: «Si tiene las manos ocupadas o está haciendo otra cosa, le va a ser difícil. Esta pantalla debería salir de primera cuando comienza a pitar».
- **Qué se hizo** (`apps/restaurante/src/Inicio.tsx`):
  - El bloque «Nuevo pedido» va primero en Inicio, antes de todo lo demás.
  - Con un pedido esperando, los avisos que iban arriba (permiso de avisos, tarjeta regalo) pasan abajo.
  - Al llegar un pedido que no se había visto, la app vuelve a Inicio, cierra el detalle que hubiera abierto y sube al principio.
- **Cómo comprobar:** `npx vitest run apps/restaurante/src/pedidoNuevoArriba.test.ts` (en rojo sin el cambio). En el teléfono: con Merchant en cualquier pestaña, pedir desde otra cuenta; el pedido aparece arriba sin tocar nada.
- **Qué NO tocar:** no volver a poner tarjetas por encima del pedido nuevo.
