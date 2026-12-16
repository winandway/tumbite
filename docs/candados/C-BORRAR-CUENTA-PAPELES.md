## C-BORRAR-CUENTA-PAPELES · /delete-account dice que se borran todos los papeles y que el dueño de un restaurante activo pasa por soporte (25 nov 2026) — todos los países · web

- **Por qué:** dictamen vigésimo segundo del auditor de tiendas. La página no decía que la cuenta es una sola (borrarla quita cliente, conductor y dueño a la vez) ni que el servidor frena el borrado del dueño de un restaurante activo (`apps/servidor/src/borrarCuenta.ts`, C-CUENTA-UNICA-RESTAURANTE).
- **Qué se hizo:** dos párrafos en «Opción 1» de `BORRAR_CUENTA` (`apps/panel/src/sitio/legales.ts`), es/en, y fecha de la página al 25 nov.
- **Cómo se comprueba:** `apps/panel/src/sitio/legales.test.tsx`, bloque C-BORRAR-CUENTA-PAPELES, visto en ROJO con el texto viejo.
