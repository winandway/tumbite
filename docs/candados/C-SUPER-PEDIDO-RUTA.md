## C-SUPER-PEDIDO-RUTA: la ficha del pedido abre desde las listas del superadmin (18 oct 2026)

- **Qué se rompió y cómo se veía:** en el superadmin, tocar un pedido en «Pedidos en curso» o en la ficha de un cliente o restaurante dejaba la pantalla en blanco.
- **Causa real:** los enlaces de las listas llevaban a `…/orders/<id>` (las direcciones del panel van en inglés desde el 13 oct) y `seccionAdmin` en `PanelApp.tsx` solo reconocía `…/pedidos/<id>`.
- **Qué se hizo:** `PanelApp.tsx` acepta `/(orders|pedidos)/<id>` (la vieja sigue por si alguien la guardó). Hallado en la auditoría final (`docs/AUDITORIA-FINAL-2026-10-18.md`, F1).
- **Prueba:** `apps/panel/src/panel/PanelApp.test.tsx` → «C-SUPER-PEDIDO-RUTA» renderiza `seccionAdmin('/orders/<id>')` y exige que pida `/datos/admin/pedidos/<id>` (en rojo antes del arreglo). `SuperPedido.test.tsx` fija que los enlaces usan `/orders/`.
- **Cómo se comprueba:** superadmin → Pedidos en curso → tocar un pedido: se abre la bitácora.
- **Qué NO tocar:** si se renombra la dirección, cambiar los dos lados (enlaces y `seccionAdmin`) y la prueba.
