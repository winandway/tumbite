## C-CARGA-PUNTA-A-PUNTA (10 dic 2026, pedido de Richard por Gerencia) — Venezuela

- **Qué se probó:** pick-up y camión del mismo conductor, aprobados en Verificaciones; precio en dólares y en bolívares; la mudanza no le llega a la pick-up; flete en efectivo y con Saldo Divoox con foto de la carga y PIN; comisión del 10 % (política `prepago-ve-express`; subirla es decisión de Richard); cancelación tardía.
- **Reglas que parecen fallos y no lo son:** el cargo de una cancelación se cobra en el viaje siguiente; máximo 3 cancelaciones cobradas al día por conductor; tope diario de cargas de Saldo Divoox; una ciudad sin conductores no ofrece el servicio.
- **Qué se rompió:** una tarifa de Carga guardada sin «valor máximo» dejaba el tope de un paquete (100): no se podía pedir ni un sofá. En producción las cuatro ciudades tenían 2.000.
- **Arreglo:** sin tope en la tarifa, Carga usa 2.000 (`viajesPasajero.ts`). Prueba en rojo en `carga.test.ts`.
- **Cómo comprobar:** `scripts/staging/probar-carga-venezuela.mjs` (corre solo en la vista previa de cada rama).
