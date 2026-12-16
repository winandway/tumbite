## C-COMMIT-SIN-PRUEBAS-LOCALES · el commit ya no corre pruebas en esta Mac (15 dic 2026) — todos los países · repo, compuerta

- **Qué pasó:** el gancho del commit corría `vitest --changed` dentro de la fila única de la máquina (C-COMPUERTA-EN-FILA, C-COMMIT-CARRIL-LIGERO). Con varias sesiones a la vez, un arreglo de emergencia esperó más de 75 minutos solo para guardar. Orden de Richard por Gerencia: se quitan las pruebas locales.
- **Qué se hizo:** `.husky/pre-commit` corre solo `npx lint-staged` y `gitleaks` sobre lo preparado, sin fila. Se borró `scripts/verify/compuerta-commit.sh`. La prueba C-COMMIT-CARRIL-LIGERO de `scripts/verify/cicd.test.mjs` pasó a C-COMMIT-SIN-PRUEBAS-LOCALES.
- **Dónde corren las pruebas ahora:** completas en la nube con cada empuje (flujo «verify»); main solo acepta una versión con ese verify en verde (C-MAIN-SOLO-VERDE). El pre-push sigue con lo rápido (C-PREPUSH-LIGERO).
- **Cómo comprobar:** `npx vitest run scripts/verify/cicd.test.mjs -t C-COMMIT-SIN-PRUEBAS-LOCALES` (visto en ROJO con el gancho viejo: fallan 2 de 2).
- **Qué NO tocar:** que el commit siga revisando formato y secretos; nunca `--no-verify` ni `HUSKY=0`; no volver a meter pruebas ni la fila en el commit sin orden de Richard.
- **De paso:** se renovó la excepción de picomatch (la fecha quedó la de main, 30 dic 2026) (GHSA-fc5q-39xc-vjpf) en `scripts/auditoria-excepciones.json`: venció el 15 dic y dejaba roja la auditoría en todas las ramas. Sigue sin versión corregida y solo la usan herramientas.
