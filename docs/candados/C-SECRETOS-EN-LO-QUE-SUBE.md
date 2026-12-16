## C-SECRETOS-EN-LO-QUE-SUBE · El verify que pide la cola revisa secretos sin recorrer la historia entera (12 dic 2026, plan CI/CD) — todos los países · GitHub Actions

- **Qué se rompió.** Lo destapó el ensayo de la cola: cuando el verify se pide con `workflow_dispatch` (la cola con su candidata, o las referencias del candado visual), la acción de gitleaks no tiene «commits que suben» y recorre la historia ENTERA: 4.842 commits, 9 min 44 s, y sale en rojo por 558 hallazgos viejos. Toda candidata de la cola habría salido roja siempre.
- **Qué se hizo.** En `compuerta.yml`, el trabajo `secretos` usa la acción de siempre con un empuje y, pedido a mano, corre el mismo gitleaks (8.30.1, bajado con su suma de comprobación) con las mismas reglas (`.gitleaks.toml`) sobre los commits que esa versión trae frente a main (`origin/main..<commit>`), igual que el candado del empuje.
- **Cómo comprobar.** `scripts/verify/cicd.test.mjs` («C-SECRETOS-EN-LO-QUE-SUBE»), comprobada en rojo quitando la suma de comprobación.
- **Qué NO tocar.** No quitar la suma ni fijar «latest». No poner `continue-on-error`.
- **Pendiente que NO es de este plan (avisado a Gerencia):** esos 558 hallazgos de la historia hay que revisarlos uno por uno; el repositorio es público. El primero que se ve es un valor en `apps/servidor/src/reloj.test.ts` (parece dato de prueba).
