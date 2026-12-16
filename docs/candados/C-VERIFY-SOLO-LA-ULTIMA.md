## C-VERIFY-SOLO-LA-ULTIMA (29 oct 2026) — infraestructura

- **Qué se rompía:** con varios push seguidos corrían tres verificaciones a la vez (más de 40 minutos cada una) y, como solo se publica la última (C-PUBLICAR-VERSION-EXACTA), producción se quedó horas en una versión vieja.
- **Arreglo:** `concurrency: verify-${{ github.ref }}` con `cancel-in-progress: true` en `.github/workflows/verify.yml`.
- **Qué NO tocar:** `publicar` sigue con `cancel-in-progress: false` (nunca se corta una publicación a medias).
