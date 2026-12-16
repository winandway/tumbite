## C-PUBLICAR-SHA-COMPLETO · la publicación compara con el commit completo de producción (11 dic 2026) — todos los países · flujo «publicar»

- **Qué se rompió:** el sexto tren (bd9412e) pasó su verificación en main y «publicar» no lo subió: «producción (d8b6faf) ya trae lo mismo o algo más nuevo». Producción se quedó en la versión anterior.
- **Causa real:** el servidor dice su versión con 7 letras y en el repositorio ya hay dos commits que empiezan por `d8b6faf`. GitHub respondió 404 a la comparación; el texto del error quedó pegado a «desconocido» y ninguna regla lo reconoció, así que se saltó la publicación sin avisar.
- **Qué se hizo:** `.github/workflows/publicar.yml` lee el commit completo de la rama que se despliega (`yapanel-build`, «deploy: <sha>») cuando empieza igual que el de producción, y una comparación que falla vale exactamente «desconocido» (con eso, la punta de main se publica como siempre).
- **Cómo comprobar:** `npx vitest run apps/servidor/src/publicarSeRecupera.test.ts` (describe C-PUBLICAR-SHA-COMPLETO, en ROJO con el flujo de antes). En vivo: `gh api repos/winandway/tumbite/compare/d8b6faf...main` da 404 y con el sha completo da «ahead».
- **Qué NO tocar:** no volver a comparar con el sha corto de `/datos/version`; no dejar que un error de `gh api` se mezcle con el estado.
