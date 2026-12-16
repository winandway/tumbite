## C-OFERTA-SUENA: la oferta al repartidor suena en la web (8 nov 2026, Richard) — todos los países

- **Qué se rompió:** la oferta llegó a los teléfonos (versión web) sin sonar: solo vibraba, y Safari en el iPhone no vibra.
- **Qué se hizo:** `apps/repartidor/src/sonidoOferta.ts`; `grandes/Oferta.tsx` y `viajes/OfertaViaje.tsx` lo llaman al mostrar la oferta. En las apps de las tiendas falta el sonido con la app abierta (va con la próxima compilación, que pide permiso a Gerencia).
- **Candado:** `apps/servidor/src/repartidorWeb.test.ts` (comprobada en rojo).
