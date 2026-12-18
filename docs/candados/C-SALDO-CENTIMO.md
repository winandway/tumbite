## C-SALDO-CENTIMO · el saldo del conductor se compara céntimo a céntimo con el cálculo congelado (18 dic 2026, Gerencia) — todos los países · servidor

- **Qué protege:** el saldo para comisiones de Driver (`/datos/repartidor/saldo-prepago`) es dinero. Para bajar la carga de la base se van a juntar sus lecturas. Antes de tocarlo, Gerencia pidió una prueba que compare la lectura vieja con la nueva, céntimo a céntimo. El bono es sagrado (C-BONO-CONDUCTOR).
- **Qué se hizo:**
  - `apps/servidor/src/pruebas/saldoPrepagoReferencia.ts` es una COPIA CONGELADA del cálculo de la ruta, tal como estaba el 18 dic 2026.
  - `apps/servidor/src/saldoCentimo.test.ts` recorre once escenarios con dos conductores de Caracas y compara la respuesta entera de la ruta con la copia en cada paso. Los escenarios: recarga, regalo de arranque vigente, saldo reservado, carga del equipo con comprobante, regalos por cobrar con un pago parcial, regalo y Saldo Divoox en revisión, retiro por pago móvil pendiente, bono que vence (la ruta lo vence y las dos ven lo mismo), deuda con crédito de la ciudad, conductor de un Fleet Partner y recargas acreditadas y fallidas.
  - Además confirma que cada escenario mueve de verdad el número que prueba: 200 por cobrar, 350 en revisión, la deuda, el bono vencido y las tres recargas.
- **Cómo comprobar (vista en ROJO):** con un céntimo de más en «reservado» la prueba falla en «saldo reservado» (250 contra 251).
- **Qué NO tocar:**
  - La copia congelada no se cambia para que la prueba pase. Si una regla de dinero cambia a propósito, con orden escrita, la copia se actualiza en el MISMO cambio y el commit lo dice.
  - Toda forma nueva de leer el saldo (juntar lecturas, una ruta de inicio en una consulta) se agrega a esta prueba y se compara con la copia.
