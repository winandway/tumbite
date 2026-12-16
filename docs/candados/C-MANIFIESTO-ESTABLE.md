## C-MANIFIESTO-ESTABLE · la etiqueta de la versión estable guarda el sistema entero, sin secretos (15 dic 2026, contrapropuesta aceptada por Gerencia) — todos los países · repositorio

- **Qué se hizo:** `scripts/estable/manifiesto.mjs` arma el manifiesto: commit, servidor publicado (`/datos/version`), huellas de `schema.sql` y `esquemaColumnas.ts`, celdas, palancas de la tabla `config` (un solo SELECT) y, con `--externos`, las versiones de las tres apps en cada tienda y los Workers. `--final` falla si falta algo o si el servidor publicado no es el commit de la etiqueta.
- **Cómo comprobar (vista en ROJO):** `npx vitest run --project marca scripts/estable/` (falló sin el guion).
- **Qué NO tocar:** las palancas solo salen con valores de sí o no; las demás van «(omitido)»; una clave que suena a secreto (secret, token, key, password, api, llave, clave…) ni se nombra; un valor con forma de llave nunca sale.
