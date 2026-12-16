## C-REWARDS-MI-NIVEL (30 oct 2026) — todos los países

- **Qué es:** `GET /datos/repartidor/mi-nivel` (solo si Rewards está activo para esa persona; si no, 404) con los cinco componentes del puntaje y su máximo (30/25/20/15/10), la experiencia por servicio, la elegibilidad y el avance al primer hito. En Driver, la tarjeta `MiNivel` debajo del nivel explica cada parte en palabras simples, como «Ratings» de Dasher.
- **Candado:** `sombra.test.ts` (los cinco componentes en orden, máximo 30 en finalización, experiencia de comida, hito de 100; 404 sin Rewards activo).
