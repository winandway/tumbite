## C-ZONAS-ANTES-DE-CONECTAR — el mapa de zonas se ve antes de conectarse (1 nov 2026, todos los países)

- **Qué se rompía:** la app Driver solo conocía la ubicación estando conectada o en camino, así que desconectada nunca pedía `/datos/repartidor/demanda` y el mapa salía sin zonas. Lo destapó la captura para Docs pedida por Richard.
- **Arreglo:** `apps/repartidor/src/Inicio.tsx` lee la ubicación una vez estando desconectada, solo si el permiso ya está dado (nunca lo vuelve a pedir), como Dasher.
- **Prueba:** `packages/compartido/src/zonasAntesDeConectar.test.ts` (comprobada en rojo).
