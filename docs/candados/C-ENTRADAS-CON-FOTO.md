## C-ENTRADAS-CON-FOTO: las tres entradas de la portada llevan foto real, sin íconos rojos (8 nov 2026, Richard) — todos los países

- **Qué pidió Richard:** los íconos rojos se leen como error o algo parado; las tres tarjetas («Quiero pedir comida», «Tengo un restaurante», «Quiero repartir») tenían que ser más atractivas.
- **Qué se hizo:** cada tarjeta lleva foto arriba (`apps/panel/public/marca/entradas/comida.webp`, `restaurante.webp`, `repartir.webp`, recortadas de las fotos de marca ya aprobadas), una etiqueta blanca con el público (Clientes / Restaurantes / Repartidores) y el botón con flecha. Todos los íconos de la portada (`.ld-icono`) pasan a negro sobre gris claro.
- **Candado:** `Landing.test.tsx` bloque C-ENTRADAS-CON-FOTO (comprobada en rojo): tres tarjetas, cada una con su foto y ninguna con `.ld-icono`.
