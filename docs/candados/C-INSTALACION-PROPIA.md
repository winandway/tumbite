## C-INSTALACION-PROPIA · cada copia activa tiene sus propios paquetes (16 dic 2026, sesión DevEx por orden de Gerencia: contrapropuesta CI/CD, fase 1 punto d) — todos los países · repositorio

- **Qué se rompió:** una copia sin `node_modules` tomaba los de la carpeta principal (otra rama): tipos y pruebas fallaban con exportaciones que no existían (Trenes, 15 dic).
- **Qué se hizo:** `node scripts/devex/instalar.mjs` corre `npm ci --prefer-offline` con la caché compartida de npm (medido: 15 s en esta Mac) y guarda la huella del package-lock; si no cambió, no hace nada. El gancho del empuje instala solo si falta; el arranque de sesión avisa.
- **Cómo comprobar (vista en ROJO):** `npx vitest run --coverage=false scripts/devex/herramientas.test.mjs` (sin paquetes propios o con el package-lock cambiado, pide instalar).
- **Qué NO tocar:** no enlazar `node_modules` de la carpeta principal en una copia; no borrar la caché `~/.npm` (es la que hace rápida la instalación).
