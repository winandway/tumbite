## C-PAPELES-POR-PAIS — los papeles se llaman como en el país del conductor (19 nov 2026) — Perú

- **Qué es:** los TIPOS de papel no cambian; cambian los NOMBRES. `packages/compartido/src/papelesPorPais.ts` (una sola pieza para Driver y el panel): en Perú, tarjeta de identificación vehicular, SOAT o CAT, revisión técnica (CITV), licencia de la clase B (mototaxi y moto) o de la clase A (carro), y antecedentes penales o Certificado Único Laboral. La identidad en Perú habla del DNI, no de la cédula.
- **Cómo se comprueba:** `packages/compartido/src/papelesPorPais.test.ts`, `packages/movil/src/candadoPagoACelular.test.ts` (DNI) y la captura `recorrido-peru-driver-papeles-es.webp`.
- **Qué NO tocar:** no crear tipos de papel nuevos por país; un país sin nombre propio usa el de siempre.
