## C-COMANDA (29 oct 2026) — todos los países

- **Qué faltaba:** el restaurante no podía imprimir la comanda (DoorDash y Uber Eats tienen impresora).
- **Arreglo:** `htmlComanda` e `imprimirComanda` (`apps/panel/src/panel/comanda.ts`): impresión del navegador en 80 mm, número, modo, programado, platos con opciones y notas (escapadas); nada de dirección ni dinero. En Pedidos: «Imprimir comanda» en aceptados y listos, e «Imprimir la comanda al aceptar» guardado en ese navegador. Docs: guía «print-tickets».
- **Prueba:** `panel/comanda.test.tsx`.
