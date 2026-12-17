## C-FICHA-HABILITACION-VERDAD · «Habilitado» dice lo que falta y cada botón sale solo cuando sirve (Richard, 25 nov 2026) — todos los países · servidor y panel

- **Qué se veía:** «Habilitación para Moto: Habilitado · No le falta nada» sin moto activa, y «Habilitar para Moto» estando ya habilitado.
- **Qué se hizo:** `GET /datos/admin/conductores/:id/pasajeros` trae `habilitacionGuardada` (la del equipo, sin el plazo) y `cumplidos`. La ficha dice «No le falta nada» en verde solo con `puedeActivar`; si no, la frase del motivo («Habilitado, pero sin moto aprobada en uso.», «Moto todavía no está abierto en su ciudad.»); «Habilitado por su plazo» cuando lo habilita el plazo. «Habilitar» solo si el equipo no lo aprobó y tiene vehículo para ese servicio; «Aprobar la edad» solo con fecha y sin la edad aprobada; «Aprobar el casco» solo con moto activa y sin casco aprobado.
- **Cómo se comprueba:** `fichaConductor.test.tsx` (tres casos). **Vistos en ROJO** con el botón siempre visible.
- **17 dic 2026 (C-CASCO-POR-HECHO, decisión de Richard):** el botón «Aprobar el casco del pasajero» y su etiqueta salieron de la ficha: el casco se da por cumplido en todos los países.
