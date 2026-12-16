## C-BORRADOR-SIN-AVISO-VACIO · «Recuperamos lo que estabas escribiendo» solo si de verdad se escribió (Richard, 25 nov 2026) — todos los formularios · compartido y panel

- **Qué se veía:** en «Cambiar ciudad» salía el aviso sin haber escrito nada (un borrador vacío guardado de antes).
- **Qué se hizo:** en la pieza única `useBorrador` (`packages/compartido/src/borrador.ts`): `borradorSinCambios` (vacío, solo espacios o igual a lo guardado, sin los campos sensibles) se usa al leer (se borra y no se avisa), al guardar y en `cargarBase` (si lo recuperado es igual a lo del servidor, deja de avisar). «Cancelar» en «Cambiar ciudad» tira el borrador.
- **Cómo se comprueba:** `packages/compartido/src/borradorSinAvisoVacio.test.tsx` y el caso de «Cambiar ciudad» en `fichaConductor.test.tsx`. **Vistos en ROJO** sin la comprobación.
