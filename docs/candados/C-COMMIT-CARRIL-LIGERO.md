## C-COMMIT-CARRIL-LIGERO · el commit no espera detrás de una verificación completa (12 dic 2026) — todos los países · compuerta local

- **Qué pasaba:** el candado del commit (`.husky/pre-commit`) esperaba en la misma fila de la máquina que las verificaciones completas. Medido el 12 dic: un commit con la fila ocupada tardó 769 segundos, y la fusión para ponerse al día con main, más de diez minutos. Lo suyo (formato de lo guardado, secretos y las pruebas de lo que cambió) es menos de un minuto.
- **Qué se hizo:** el candado del commit espera en el carril ligero, el mismo candado de máquina del empuje ligero (`~/.cache/divoox-prepush-ligero.lock`). Sigue pasando por `en-fila.mjs` (de a uno, mitad de los núcleos) y corre `compuerta-commit.sh` entera.
- **Prueba (vista en rojo):** `scripts/verify/cicd.test.mjs`, describe C-COMMIT-CARRIL-LIGERO.
- **Qué NO tocar:** no quitar ningún paso de `compuerta-commit.sh`; no sacar el commit de `en-fila.mjs`. Vale para todos cuando la carpeta principal traiga main (los ganchos salen de ahí).
