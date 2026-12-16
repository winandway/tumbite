## C-GANCHO-CAE-COMPLETO · El empuje de una rama vieja no muere sin el guion ligero (12 dic 2026, orden de Gerencia) — todos los países · herramientas

- **Qué se rompía (antes de encenderlo):** los ganchos de git de TODAS las carpetas de trabajo salen de la carpeta principal (`core.hooksPath`), pero el guion ligero de C-PREPUSH-LIGERO se busca en la carpeta de quien empuja. Al traer main a la carpeta principal, toda rama cortada antes de c27dd31552 (la mayoría el 12 dic) habría fallado al empujar con «no se encuentra el módulo prepush-ligero.mjs».
- **Qué se hizo:** `.husky/pre-push` usa el guion ligero si la carpeta lo trae; si no, corre `npm run verify`, la verificación completa de siempre. No baja ninguna exigencia.
- **Cómo comprobar:** `npx vitest run scripts/verify/cicd.test.mjs` corre el gancho de verdad en una carpeta de mentira con y sin el guion (vista en rojo sin el cambio: llamaba al guion ligero que no existe).
- **Qué NO tocar:** no quitar la rama `else`. La carpeta principal no se trae a main hasta que esto esté en main y su dueña la suelte (Gerencia avisa).
