## C-EDAD-EN-MANO (29 oct 2026) — todos los países

- **Qué se rompía:** el carrito dejaba elegir «En la puerta» en un pedido con alcohol (visto en la compra de prueba de Richard con cerveza). Al llegar, el repartidor no podía entregarlo: el sistema exige en mano con documento.
- **Arreglo:** en `POST /pedidos`, si alguna línea `requiereEdad` y la entrega es «puerta», pasa a «mano» (con su PIN). En la app, las líneas guardan `requiereEdad`; con alcohol o tabaco, «En la puerta» sale apagada y aparece el aviso de los 21 años.
- **Prueba:** `tiendasVitrina.test.ts` («C-EDAD-EN-MANO», en rojo sin el arreglo).
