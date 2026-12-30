## C-PRIVACIDAD-MENORES · la política de privacidad cuenta qué se guarda de un menor en los viajes fijos que ya existían (30 dic 2026, auditor de tiendas; Richard: «Sí, publicarlo») — todos los países · web

- **Qué estaba mal:** la política decía que no recogemos datos de menores de 13 años a sabiendas, y un viaje fijo para un menor guarda su nombre y un PIN que da un adulto, sin preguntar la edad.
- **Qué se hizo:** secciones 2, 6 y 10 de `apps/panel/src/sitio/legales.ts`, en español e inglés: qué se guarda, quién lo ve, cuánto dura, qué se borra con la cuenta y que ya no se crean viajes nuevos.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/panel/src/sitio/legales.test.tsx`.
- **Qué NO tocar:** el texto dice lo que hace el código. Si cambia quién ve el nombre, el borrado de la cuenta (`borrarCuenta.ts`) o C-SIN-VIAJES-DE-MENORES, se cambia en el mismo trabajo.
