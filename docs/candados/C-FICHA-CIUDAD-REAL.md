## C-FICHA-CIUDAD-REAL · la ficha del cliente dice su ciudad real, nunca una raya (3 dic 2026, Gerencia) — todos los países

- **Qué pasaba.** La ficha del cliente leía solo la zona con servicio: quien dio su ciudad real al registrarse pero vive donde todavía no hay servicio (Caja Seca, Nueva Bolivia…) salía con «Ciudad: —», aunque el tablero de Clientes ya decía «Caja Seca · sin servicio» (C-CLIENTES-CIUDAD-REAL). Eran 13 clientes reales.
- **Qué se hizo.** `GET /datos/admin/clientes/:id` devuelve la zona o, si no tiene, la ciudad que dio (`lugar_ciudad`) con `sinServicio`. La ficha dice «Caja Seca · sin servicio» o, sin ningún dato, «Sin ciudad (se le pregunta al abrir la app)», igual que el tablero.
- **Dónde más se buscó.** La ficha del conductor ya decía dónde vive con «En espera de su ciudad»; la del comercio siempre tiene su zona (ninguno sin zona en producción); pedidos, tickets y el buscador usan la zona del pedido. La lista de Clientes no muestra ciudad.
- **Candados.** `rutas/clientesNuevos.test.ts` y `SuperFichas.test.tsx` (rojo comprobado sin el arreglo); candado visual «Ficha del cliente» (cabecera y datos).
