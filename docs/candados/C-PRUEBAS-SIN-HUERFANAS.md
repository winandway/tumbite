## C-PRUEBAS-SIN-HUERFANAS (ETP-3x, 3 nov 2026). Todos los países.

- **Qué se rompía:** `apps/panel/src/panel/detalleConciliacion.test.ts` (ETP-3) nunca corría en `npm run verify` ni en CI: el bloque `panel` de `vitest.config.mts` solo incluía `*.test.tsx`. Una prueba que no corre no protege nada y hace creer que el candado está puesto.
- **Qué se hizo:** el bloque `panel` incluye `apps/panel/src/**/*.test.{ts,tsx}`. Revisado con `git ls-files '*.test.ts' '*.test.tsx'`: era la única huérfana del repositorio. Candado general: `apps/servidor/src/pruebasHuerfanas.test.ts` lista todas las pruebas del repositorio y exige que cada una caiga en el `include` de algún bloque.
- **Prueba (comprobada en rojo el 3 nov):** con el include viejo del panel, `pruebasHuerfanas.test.ts` cae y nombra `detalleConciliacion.test.ts`.
- **Qué NO tocar:** un bloque nuevo de vitest o una carpeta nueva de pruebas entra en `projects`; no se escriben pruebas fuera de esos patrones.
