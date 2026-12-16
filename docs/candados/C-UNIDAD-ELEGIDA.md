## C-UNIDAD-ELEGIDA — el repartidor elige millas o kilómetros (1 nov 2026, pedido de Richard, todos los países)

- **Qué hay:** `elegirUnidadDistancia` en `packages/compartido/src/distancia.ts` (lo elegido manda sobre el país en `textoDistancia` y `textoDistanciaCorta`). App Driver: `piezas/UnidadDistancia.tsx` («Distancias en: Millas | Kilómetros» en el perfil), guardado en el celular y cargado al abrir (`useUnidadDistancia` en `Inicio.tsx`). Sin elección, manda el país (C-DISTANCIA-POR-PAIS). `/repartidor/estado` trae `zonaId`.
- **Prueba:** `distancia.test.ts` → «C-UNIDAD-ELEGIDA», comprobada en rojo.
