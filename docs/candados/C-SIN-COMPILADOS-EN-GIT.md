## C-SIN-COMPILADOS-EN-GIT · la salida de Gradle de los módulos nativos no va al repositorio (16 dic 2026, Gerencia) — todos los países · apps Android

- **Qué se rompió:** `packages/actualizar-play/android/build/` y `packages/meta-eventos/android/build/` quedaron guardados en git (745 archivos generados).
- **Causa real:** `.gitignore` deja entrar `packages/*/android/` (código de los módulos) y no excluía su carpeta `build`.
- **Qué se hizo:** fuera del índice (`git rm --cached`) y `.gitignore` excluye `packages/*/android/build/` y `.gradle/`.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run scripts/tiendas/sinCompiladosEnGit.test.mjs`.
- **Qué NO tocar:** el código fuente de esos módulos (`android/src`, `android/build.gradle`) sí va en git.
