## C-PERMISO-DEL-TEXTO-DE-HOY (10 dic 2026, dictamen del auditor de tiendas) — todos los países · servidor, web y Driver

- **Qué se rompió.** Al cambiar de proveedor, un «sí» dado a un texto que no hablaba de China seguía abriendo el chat.
- **Qué se hizo.** Un permiso de Camila vale solo si se dio con el texto de hoy: `VERSION_PERMISO_IA_CHAT`, `VERSION_LINEA_IA` o el aviso vigente de Driver (una sola consulta en `camila/memoria.ts`). Un «no» vale siempre. La pantalla manda qué versión mostró; a la app publicada con el texto viejo no se le repite la pregunta y se le contesta sin IA. La política dice la excepción: el proveedor de IA puede usar lo recibido para mejorar.
- **Cómo comprobar.** `npx vitest run apps/servidor/src/camila/permisoIaChat.test.ts apps/servidor/src/camila/chatWebSinMuro.test.ts`.
- **Qué NO tocar.** No cambiar el texto de un permiso sin subir su versión.
- **Tiendas (11 dic, dictamen del auditor).** Google: Merchant declara las fotos como compartidas; Driver quedó declarado de más y se desmarca en el siguiente envío. Apple: la ficha no cambia. Driver de iPhone no pasa de TestFlight interno hasta que Richard apague «Improve the model for everyone» en DeepSeek.
- **Cambio del 26 dic 2026 (orden de Richard vía Gerencia, C-CAMILA-ANDROID-SIN-PERMISO):** hay una versión propia para el aviso de Android (`VERSION_AVISO_IA_FOTOS`), que no cuenta como respuesta sobre el chat.
