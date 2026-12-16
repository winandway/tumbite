## C-SIN-LUGAR-SEGURO-DIRECTO: un pedido cobrado en mano no se deja en un lugar seguro (19 oct 2026)

- **Qué se rompía:** en un pedido en efectivo o por transferencia al repartidor, «Dejar en lugar seguro» marcaba el pedido como entregado sin que nadie cobrara. Rojo comprobado: la ruta respondía 200.
- **Cómo quedó:** la entrega con `modo=seguro` de un pedido directo responde 409 y explica que el camino es «El cliente no pagó». La app del repartidor no muestra el campo del lugar seguro en esos pedidos (`testID="sin-lugar-seguro"`). Igual que DoorDash con los pedidos en efectivo.
- **Prueba:** `internacional.test.ts`, «un pedido cobrado en mano no se deja en un lugar seguro…», y la comprobación de piezas de las apps.
