## C-REWARDS-AJUSTES (30 oct 2026) — todos los países

- **Qué es:** Superadmin → «Rewards» cambia sin publicar: umbrales de Plata, Oro y Diamante (en orden, si no 400), porcentaje del margen (0 a 50), tope por premio, entregas por hito y presupuesto por ciudad y mes (`rewards_presupuesto`). Se guardan en `config.rewards_ajustes`; el cálculo diario y «Mi nivel» los leen (`leerAjustes`). Arranca con porcentaje 0 y sin presupuesto: nada se paga hasta que el equipo los fije.
- **Candado:** `sombra.test.ts` (los umbrales nuevos cambian el nivel; el presupuesto se guarda; fuera de orden se rechaza), `reputacion.test.ts` (umbrales ajustables) y `SuperRewards.test.tsx` (el formulario manda los valores en centavos).
