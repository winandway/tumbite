## C-OPERACIONES-EN-PRIVACIDAD · La política dice qué ven los gerentes de la zona (10 dic 2026, auditor de tiendas) — todos los países

- **Qué pasaba:** Driver no podía ir a Google Play: la política no nombraba al Gerente de Operaciones (ve los retiros por pago móvil con banco, cédula y celular) y decía que el líder solo ve a su equipo, cuando el Gerente ve las desconexiones y cuentas trabadas de toda su zona.
- **Qué se hizo:** dos párrafos en la sección 4 de la política (`apps/panel/src/sitio/legales.ts`), en los dos idiomas, y la fecha.
- **Cómo comprobar:** `legales.test.tsx` (C-OPERACIONES-EN-PRIVACIDAD, comprobado en rojo) y `/privacy`, `/es/privacy`.
- **Regla:** si un gerente (de Zona o de Operaciones) pasa a ver un dato nuevo, la política se actualiza en el mismo trabajo.
