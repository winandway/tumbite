## C-VIAJE-PROPINA-MANO · Con efectivo o pago móvil, la propina se da en mano (14 nov 2026) — Venezuela y EE. UU. (Carro, Moto, Envíos)

- **Qué es:** como inDrive y Ridery, la app no cobra propina cuando el viaje se paga en efectivo o por pago móvil (no hay cobro por saldo); al terminar dice «Si quieres dejar propina, dásela a tu conductor» (en un envío, «al recoger el paquete»). La propina con tarjeta (C-VIAJE-PROPINA) sigue igual.
- **Dónde:** `apps/cliente/src/viajes/ViajeEnCurso.tsx` (`testID="viaje-propina-mano"`), textos `propinaEnMano` en `apps/cliente/src/viajes/textos.ts`. Prueba: `packages/compartido/src/envioTextos.test.ts`.
