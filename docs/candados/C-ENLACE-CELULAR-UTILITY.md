## C-ENLACE-CELULAR-UTILITY · el botón «mandarle el enlace para verificar» sale con la plantilla aprobada como utilidad (7 dic 2026) — todos los países

- **Qué se rompió.** Con una cuenta en español, el botón del equipo respondía que la plantilla no estaba aprobada.
- **Causa real.** Meta aprobó `divoox_verificar_celular` en español como MARKETING, y como promoción no se manda nada.
- **Qué se hizo.** `divoox_confirmar_cuenta` entra a las plantillas y a `REEMPLAZO_UTILITY`; el enlace elige con `plantillaParaMandar`.
- **Cómo comprobar.** `apps/servidor/src/rutas/codigoLlega.test.ts`.
- **Qué NO tocar.** Una plantilla clasificada como MARKETING no se manda: se usa su variante UTILITY o nada.
