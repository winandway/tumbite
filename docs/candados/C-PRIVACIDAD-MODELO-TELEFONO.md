## C-PRIVACIDAD-MODELO-TELEFONO · la política dice la marca y el modelo del teléfono que mandan las apps (16 dic 2026, auditor de tiendas) — todos los países · web

- **Qué se rompió:** las apps mandan la marca y el modelo del teléfono al registrar los avisos y la política de privacidad no lo decía. El auditor dio NO APTO a Merchant 0.1.37.
- **Causa real:** C-RASTREO-NO-SE-APAGA sumó `fabricante` y `modelo` en `packages/movil/src/avisos.ts` sin tocar `legales.ts`. Driver 0.1.116 salió así.
- **Qué se hizo:** la frase en «Datos técnicos», en español y en inglés, y fecha nueva en la política.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/panel/src/sitio/legales.test.tsx`; en vivo, divoox.com/es/privacy y divoox.com/privacy.
- **Qué NO tocar:** un dato nuevo que mande una app entra en la política en el mismo cambio.
