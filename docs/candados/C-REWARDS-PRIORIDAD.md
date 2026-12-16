## C-REWARDS-PRIORIDAD (30 oct 2026) — todos los países

- **Qué es:** al ofrecer un pedido, dentro del mismo tramo de medio kilómetro, el repartidor de mejor nivel de reputación recibe primero (como Platinum de DoorDash). Va después del turno reservado y antes del destacado; nunca salta la distancia. Apagada por defecto: se enciende en Superadmin → Rewards (`prioridadDespacho`). Solo cuenta el nivel de los participantes del piloto (`nivel_rep` en `libresEn`).
- **Candado:** `prioridadNivel.test.ts` (apagada = orden de siempre; encendida = gana el nivel dentro del tramo; el turno sigue primero).
