## C-FLEX-TASA · Doble moneda con la tasa del día (Venezuela, 28 oct 2026)

- La tasa oficial (bolívares por dólar) se lee una vez al día de la página pública del Banco Central (`leerTasaBcv` en `packages/compartido/src/flexCobro.ts`; `apps/servidor/src/flex/tasas.ts`) y se guarda en `tasas_cambio`. Si no responde, se usa la última con su fecha (`deHoy: false`). La tasa que pone la empresa manda ese día. La caja suma todo en dólares (`enDolares`). Evidencia: `docs/investigaciones-rea/2026-10-28-tasa-bcv.md`.
- **Prueba:** `apps/servidor/src/flex/cobros.test.ts` (la página del Banco Central siempre simulada), `flexCobro.test.ts`, y la caja en `PantallasRutas.test.tsx`; comprobada en rojo.
- **No tocar:** las pruebas nunca llaman a la página real; Divoox no cambia dinero, solo muestra la equivalencia.
