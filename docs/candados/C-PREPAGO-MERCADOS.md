## C-PREPAGO-MERCADOS (2 nov 2026) — Venezuela y Colombia

- **Qué es:** Richard dio el permiso comercial y legal del prepago de conductores por país. `schema.sql` siembra (INSERT OR IGNORE, ids `prepago-ve-ride`, `prepago-ve-car`, `prepago-ve-express` y los mismos con `co`) políticas `tipo_cuenta = 'conductor'`, modalidad `prepago`, 10 % (`{"tipo":"porcentaje","pb":1000}`), con `revision_legal_aprobada = 1` y la nota del permiso.
- **Qué NO cambia:** EE. UU. sigue con Stripe Connect (sin política de prepago); Comida y Mercado siguen con `comisionPb` del país. Moto y Carro siguen apagados en producción hasta lo legal de pasajeros.
- **Fuentes y decisión:** `docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md`.
- **Prueba:** «C-PREPAGO-MERCADOS» en `finanzas/finanzas.test.ts` (en rojo sin la siembra).
- **Qué NO tocar:** el equipo puede cambiar el porcentaje desde el panel de finanzas; la siembra no lo pisa.
