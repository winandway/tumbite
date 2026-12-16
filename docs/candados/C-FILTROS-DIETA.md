## C-FILTROS-DIETA (29 oct 2026) — todos los países

- **Qué faltaba:** no se podía marcar un plato como vegetariano, vegano, sin gluten, halal o picante, ni filtrar por eso (DoorDash y Uber Eats lo tienen).
- **Arreglo:** lista cerrada `ETIQUETAS_DIETA` con sus nombres y `leerEtiquetasDieta` en `packages/compartido/src/catalogo.ts`; `esquemaPlato.etiquetas` (sin repetir, orden fijo). Columna `platos.etiquetas` (texto «vegano,halal») por COLUMNAS de `esquema.ts`, nunca en schema.sql. El buscador (`rutas/buscar.ts`) acepta `dieta=` con o sin `q`; con marca, el restaurante sale solo si tiene un plato con ella. Panel (Menu.tsx) y app del restaurante (MiMenu.tsx) envían SIEMPRE las marcas al guardar: un PUT sin ellas las borraría. Cliente: filtros en el buscador y marcas en verde en el menú. Docs: guía «dietary-filters».
- **Prueba:** `apps/servidor/src/filtrosDieta.test.ts`.
