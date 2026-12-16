## C-RECORRIDO-REINTENTA-RED · navegación colgada (3 nov 2026). Todos los países.

- **Qué pasó:** en la corrida 41705969872 del sitio de pruebas el alojamiento tardó 817 s en servir el HTML de `/app/` (200, pero colgado) y el recorrido en inglés llegó al límite de 15 minutos; el mismo código pasó en la corrida anterior. Fallo del alojamiento, no de la app.
- **Qué se hizo:** `e2e/recorrido/fixtures.ts` envuelve `page.goto` de toda página (la del fixture y las de `browser.newContext().newPage()`): si la carga no termina en 60 s, se repite hasta 3 veces; cualquier otro error sale tal cual.
- **Qué NO tocar:** solo se repite el tiempo agotado de la navegación; nunca una respuesta de error ni una espera de la app.
