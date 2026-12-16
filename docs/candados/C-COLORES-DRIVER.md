## C-COLORES-DRIVER (30 oct 2026) — todos los países

- La barra de abajo y la campana del Driver eran imágenes azules (fuera de la paleta) con un punto rojo PINTADO en la campana y en Perfil, que parecía un aviso aunque no hubiera ninguno. Ahora son íconos vectoriales (`@expo/vector-icons` 15.0.2, Ionicons, MIT) en los colores de la marca: activo en rojo, el resto gris, campana en negro; el punto rojo solo sale con avisos reales.
- Piezas: `apps/repartidor/src/piezas/BarraInferior.tsx` y `CabeceraDriver.tsx`. Prueba: `e2e/recorrido/coloresDriver.spec.ts` (rojo comprobado con el código viejo; captura en `docs/capturas/driver-colores-es.png`).
