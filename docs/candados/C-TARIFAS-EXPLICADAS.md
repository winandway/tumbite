## C-TARIFAS-EXPLICADAS (2 nov 2026) — todos los países

- **Qué es:** debajo del total del carrito, «¿Qué son estas tarifas?» abre qué es cada cargo (como «Fees & Estimated Tax» de DoorDash).
- **Cómo funciona:** `packages/compartido/src/explicacionTarifas.ts` arma los textos con la configuración REAL del país del restaurante (la misma que calcula el total); el impuesto solo aparece donde se cobra; la propina dice 100 % para el repartidor (REQUISITOS.md).
- **Prueba:** `explicacionTarifas.test.ts` (en rojo si un monto se escribe a mano).
- **Qué NO tocar:** nunca escribir montos fijos en esos textos.
