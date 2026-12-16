## C-HOY-VIAJES: la tarjeta «Hoy» de Driver dice «Viajes» cuando solo hubo viajes (22 nov 2026, Gerencia) — todos los países

- **Qué se veía:** un conductor de moto con pasajero veía «4 Entregas» en su inicio. No entregó nada: hizo viajes.
- **Causa:** la tarjeta sumaba entregas y carreras y siempre les decía «Entregas».
- **Arreglo:** `palabraDeHoy` (`apps/repartidor/src/piezas/resumenDiaLogica.ts`): solo viajes de pasajeros → «Viajes» / «Trips»; solo entregas, las dos cosas o nada todavía → «Entregas». `ResumenDia` recibe la palabra; `Inicio.tsx` la pasa en sus dos usos.
- **Candado:** `apps/repartidor/src/piezas/resumenDiaLogica.test.ts`, visto en rojo antes del arreglo.
- **Dónde se ve hoy:** Driver web al publicar; en las tiendas, con la próxima compilación de Driver (no se compiló).
- **No tocar:** no volver a una sola palabra fija para la cuenta del día.
