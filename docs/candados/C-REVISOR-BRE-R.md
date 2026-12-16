## C-REVISOR-BRE-R (2 nov 2026) — arreglos del revisor para BRE-1 a BRE-4. Todos los países.

- **Retraso honesto:** `rangoLlegada` (`packages/compartido/src/seguimientoHonesto.ts`) marca `atrasado` cuando ni el rango mínimo cabe antes del «a más tardar»; la app del cliente y el enlace compartido dicen «Viene con retraso» y esconden el «a más tardar». Pruebas: `seguimientoHonesto.test.ts`, `PedidoCompartido.test.tsx`.
- **Pedido de prueba:** sin «Reportar un problema» y sin QR de recogida (panel `Pedidos.tsx`, app `Inicio.tsx`); tope `PRUEBAS_POR_DIA` = 10 en `pedidoPrueba.ts` (429). Pruebas: `PedidosPrueba.test.tsx`, `pedidoPrueba.test.ts`. Todas comprobadas en rojo.
- **Guías:** «test-order» y «compliments-and-reasons» llevan capturas reales (panel local y app web del cliente compilada); originales en `docs/capturas/`.
