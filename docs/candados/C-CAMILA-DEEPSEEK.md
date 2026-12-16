## C-CAMILA-DEEPSEEK (10 dic 2026, orden de Richard) — todos los países · servidor

- **Qué se rompió.** El saldo prepago de Gemini se agotó (402) y Camila quedó en el menú genérico. Richard no lo recarga: el texto de Camila (y «Mejorar redacción» de los tickets, que usa su mismo modelo) pasa a DeepSeek V4.1 Flash.
- **Qué se hizo.** `camila/modelo.ts` llama a `deepseek-flash` sin razonamiento, con la variable secreta `DEEPSEEK_API_KEY`. Mismos topes (C-CAMILA-TOPE), con precios de hora pico: 0,30 de entrada y 1,20 de salida por millón. La privacidad y el permiso del chat dicen que el proveedor puede guardar el texto en China.
- **Cómo comprobar.** `npx vitest run apps/servidor/src/camila/modelo.test.ts`. Sin la variable, Camila contesta sin IA.
- **Qué NO tocar.** Ver C-FOTOS-DEEPSEEK: las fotos, el catálogo y las capturas del chat también van a DeepSeek.
- **`modeloGuard.ts`** es solo de modelos de imagen: el candado del modelo de texto es la lista cerrada `MODELOS_CAMILA`.
