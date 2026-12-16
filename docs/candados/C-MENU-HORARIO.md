## C-MENU-HORARIO (30 oct 2026) — todos los países

- **Qué es:** menús por horario (estudio E1, pág. 3; DoorDash y Uber Eats): franja diaria por categoría en `horarios_categoria`, editada en el panel (`HorariosMenu.tsx`, `PUT /datos/mi-restaurante/horarios-categoria`). Fuera de su franja, la ficha pública no muestra esos platos y devuelve `fueraDeHorario` (la app dice cuándo se sirven); `lineasDeRestaurante` rechaza pedirlos (con la hora de la franja si el pedido es programado). Regla única: `categoriaEnHorario` (compartido).
- **Candados:** `catalogo.test.ts` («menús por horario») y `HorariosMenu.test.tsx`. Guía: Docs → «Horarios del menú».
