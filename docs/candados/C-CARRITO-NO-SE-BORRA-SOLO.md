## C-CARRITO-NO-SE-BORRA-SOLO (31 oct 2026) — todos los países

- **Qué se veía:** en el simulador de iPhone, «Pedir otra vez» abría el carrito lleno y a los pocos segundos quedaba «Tu carrito está vacío», sin tocar nada.
- **Causa real:** la pantalla del pedido pregunta el seguimiento cada 5 segundos y en cada vuelta vaciaba el carrito si el pedido no estaba en «pago pendiente». Al abrir el carrito encima, la pantalla seguía viva detrás y borraba el carrito nuevo. Le pasaba a cualquiera con un pedido abierto detrás que empezara otro carrito.
- **Arreglo:** se vacía una sola vez y solo al llegar recién pagado (`?nuevo=1`, que usan el pago en la app, el pago en la web con 3D Secure y el cobro directo). Prueba `packages/compartido/src/carritoNoSeBorra.test.ts` (comprobada en rojo).
