## C-DOS-CAJAS-VISIBLES (14 dic 2026, Gerencia por orden de Richard) — Venezuela (todo país con fondo en su moneda) · panel y superadmin

- **Qué se rompió:** se habló del fondo en bolívares de Yuswaldo como si fuera saldo para vender. La tabla «Saldo de Gerentes de Zona» del superadmin tenía una sola columna, «Fondo», que en realidad es el saldo para vender en dólares: decía «$0.00» aunque él tenía bolívares para pagar.
- **Arreglo:** `listarAgentes` (`apps/servidor/src/agentes.ts`) trae `fondoBs` con la misma cuenta de `sqlFondoBsDisponible` (null si nunca le cargaron bolívares). La tabla y la ficha muestran dos columnas con su nombre y su moneda: «Saldo para vender (USD)» y «Fondo para pagar (Bs.)», los mismos nombres del panel del Gerente (C-GERENTE-DOS-CAJAS).
- **Candados en código:** `apps/panel/src/panel/dosCajasVisibles.test.tsx` (la tabla con las dos columnas y los bolívares; el panel del Gerente con las dos tarjetas juntas) y `gerenteDosCajas.test.ts` (la lista trae `fondoBs`). Vistas en rojo sin la columna y sin el dato del servidor.
- **NO tocar:** nunca volver a una sola columna «Fondo»; los nombres de las cajas son los mismos en el panel, el superadmin y Docs.
