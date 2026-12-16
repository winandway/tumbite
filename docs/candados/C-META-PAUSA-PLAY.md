## C-META-PAUSA-PLAY · el SDK de Meta fuera de Driver y Divoox hasta que Google apruebe sus formularios (1 dic 2026, decisión de Gerencia) — todos los países · apps

- **Qué pasó.** El auditor de tiendas dio NO APTO a Driver 0.1.83 (con «Mi equipo»): el SDK de Meta (C-META-MEDICION) mete el permiso del ID de publicidad y manda datos a Meta, y la «Seguridad de los datos» de Play todavía dice «No data shared».
- **Qué se hizo.** `expo.autolinking.exclude: ['@tumbite/meta-eventos']` en `apps/repartidor/package.json` y `apps/cliente/package.json` (comprobado: el módulo sale del enlazado, de 28 a 27) y fuera el plugin `meta-sdk-android` de sus `app.json`. El código JS sigue igual: sin el módulo nativo, `MetaEventos` es null y nada se mide.
- **Candado.** `packages/movil/src/candadoMetaMedicion.test.ts` exige la exclusión y la falta del plugin mientras dure la pausa (rojo comprobado con el estado anterior).
- **TERMINADA el 1 dic 2026 (C-META-SDK-VUELVE, abajo).** El SDK está otra vez enlazado.
- **Para volver (hecho).** Cuando Google apruebe los formularios de `docs/TIENDAS.md`: quitar la exclusión, reponer el plugin e invertir el candado, en la misma versión.
