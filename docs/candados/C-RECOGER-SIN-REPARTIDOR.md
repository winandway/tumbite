## C-RECOGER-SIN-REPARTIDOR (BRE-7b, 2 nov 2026). Todos los países.

- **Qué se rompía:** en un pedido para recoger, la app del cliente hablaba de repartidor («Buscando repartidor…», «Llega en…», paso «En camino», «A más tardar … · undefined»), dejaba una tarjeta vacía al entregar, el carrito pedía «Propina para tu repartidor» con 20 % (la propina va al restaurante) y el pedido podía salir sin PIN si el cliente lo había apagado en «En mano».
- **Arreglo:** `apps/cliente/src/app/order/[id].tsx` (`recoge`, `estadosRecoger`, `pasosRecoger`, `listoEn`, `pediste.recoger`), `apps/cliente/src/app/cart.tsx` + `textos.ts` (`propinaRecoger`, `propinaNotaRecoger`, `notasRecoger`, propina en 0 % al elegir recoger), `apps/servidor/src/rutas/pedidos.ts` (la recogida crea PIN siempre).
- **Candados:** `e2e/recorrido/recogerCompleto.spec.ts` (comprobado en rojo quitando el arreglo de la pantalla) y la prueba BRE-7b de `apps/servidor/src/rutas/cupones.test.ts`.
