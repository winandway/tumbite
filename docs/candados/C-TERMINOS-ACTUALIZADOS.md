## C-TERMINOS-ACTUALIZADOS (31 oct 2026) — todos los países

- **Qué es:** como DoorDash («Acuerdo de términos y condiciones actualizado»), si los términos de los repartidores cambian, cada repartidor los lee y los acepta antes de conectarse. Queda registrado quién aceptó qué versión y cuándo (tabla `terminos_aceptados`, sin llave foránea para no trabar el borrado de cuentas).
- **Cómo se cambia la versión:** `VERSION_TERMINOS` en `packages/compartido/src/terminos.ts` = la fecha de «Actualizado» de `apps/panel/src/sitio/legales.ts`. Al registrarse se acepta la vigente. Al revisor de las tiendas no se le pide.
- **Prueba:** `apps/servidor/src/rutas/terminos.test.ts` (comprobada en rojo).
