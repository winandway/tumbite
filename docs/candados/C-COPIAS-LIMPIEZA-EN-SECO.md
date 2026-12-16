## C-COPIAS-LIMPIEZA-EN-SECO · inventario de copias que se podrían limpiar, sin borrar nada (16 dic 2026, sesión DevEx por orden de Gerencia: contrapropuesta CI/CD, fase 1 punto b) — todos los países · Mac del equipo

- **Qué se hizo:** `node scripts/devex/copias.mjs inventario --salida <archivo.md>` lista las copias sin cambios sin commit ni archivos nuevos y con su punta ya en origin/main o empujada igual a su rama; las demás quedan con su motivo. La lista va a Gerencia.
- **Cómo comprobar (vista en ROJO):** `npx vitest run --coverage=false scripts/devex/herramientas.test.mjs` (una copia con un archivo sin commit o un commit sin empujar nunca sale como limpiable).
- **Qué NO tocar:** el guion nunca borra. Limpiar es orden expresa de Gerencia, una por una, con `git worktree remove` (que se niega si hay cambios).
