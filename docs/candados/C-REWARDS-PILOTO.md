## C-REWARDS-PILOTO (30 oct 2026) — todos los países

- **Qué es:** Rewards sale del modo sombra para el piloto. `modoRewards`: «sombra» en el sitio de pruebas (todos), «piloto» en producción solo con la variable `REWARDS_MODO=piloto` y solo para los participantes (`piloto_participantes`), «apagado» en cualquier otro caso. `/datos/repartidor/estado` trae `reputacion` (puntaje, nivel, provisional, lo que falta para el siguiente) cuando está activo para esa persona, y Driver la muestra en lugar del nivel viejo por puntos.
- **Para encender en producción:** variable `REWARDS_MODO=piloto` en YaDominios Cloud → sitio tumbite. Para apagar: quitarla o poner `apagado`. Nada se paga en este paso.
- **Candado:** `sombra.test.ts` (fuera del piloto no aparece, dentro con el modo sí, el reloj de producción calcula solo a los participantes).
