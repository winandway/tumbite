## C-GERENTE-SIN-SALDO-EN-EEUU (16 dic 2026, Estados Unidos · Driver)

- **Qué se rompió:** a un conductor de Estados Unidos, la tarjeta «Your Zone Manager» del inicio le decía «Helps you get started and sells you balance». Allá no hay saldo prepago: el conductor cobra por Stripe Connect. El auditor de tiendas marcó NO APTAS las capturas de Novi por eso.
- **Causa real:** el subtítulo era un texto fijo, igual en todos los países.
- **Qué se hizo:** `vendeSaldoEn(pais)` en `apps/repartidor/src/grandes/gerenteSaldo.ts`. En Estados Unidos la tarjeta dice «Helps you get started and runs your team» / «Te ayuda a empezar y organiza tu equipo». En los demás países sigue igual.
- **Prueba:** `gerenteSinSaldoEeuu.test.ts`, comprobada en rojo con el fallo puesto.
- **Qué NO tocar:** ningún texto de Driver promete saldo prepago a un conductor de Estados Unidos.
