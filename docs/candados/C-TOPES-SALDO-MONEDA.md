## C-TOPES-SALDO-MONEDA — los topes de la carga de saldo a mano van en la moneda del país (19 nov 2026) — Perú

- **Qué pasaba:** los topes de «Saldo de conductores» eran «centavos de dólar» aplicados a cualquier moneda: 5.000 habrían sido 50 soles.
- **Arreglo:** `topesSaldoDe` en `apps/servidor/src/saldoConductores.ts`: en PEN, 200 soles por carga, 40 de regalo de arranque y 1.200 de presupuesto por ciudad.
- **Cómo se comprueba:** `motoPeru.test.ts` («en Ica el equipo puede cargar hasta 200 soles de una vez»).
- **Deuda anotada:** el Agente Divoox (paga ganancias en efectivo) sigue solo en USD y VES, con CHECK en tres tablas. En Ica el líder vende saldo como PUNTO DE VENTA en soles, que ya sirve a cualquier moneda (probado en el guion).
