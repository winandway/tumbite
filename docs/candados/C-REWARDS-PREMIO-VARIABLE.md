## C-REWARDS-PREMIO-VARIABLE (30 oct 2026) — todos los países

- **Qué es:** decisión de Richard: el premio es un porcentaje configurable del margen de contribución real de las entregas que cuentan, con tope. `montoPremio(margen, porcentaje, tope)` en compartido; `margenDe` suma `pedidos.ganancia` de las últimas entregas pagadas (tantas como el hito). El hito y el porcentaje salen de Superadmin → Rewards. Con porcentaje, tope o margen en cero no se registra ningún premio (ninguna obligación). Viajes y Flex todavía no aportan margen (Fase 3).
- **Candado:** `rewardsHitos.test.ts` (porcentaje, tope, ceros) y `sombra.test.ts` (10 % de 10 entregas de 6,50 = 6,50 de premio «ganado»; con 0 % no hay fila).
