## C-PRIVACIDAD-EVENTOS-DRIVER — la política dice que Driver manda eventos de uso (24 nov 2026) — todos los países

- **Qué faltaba:** Divoox Driver manda a nuestro servidor pasos de uso ligados a la cuenta (asistente abierto, cámara abierta, foto tomada, foto que no se pudo tomar o subir y su motivo) y la política no lo decía; el auditor de tiendas (dictamen vigésimo) lo puso como condición para declarar «App interactions» y «Diagnostics» en Seguridad de los datos de Google Play.
- **Arreglo:** un párrafo nuevo en la sección de datos de la política de privacidad, en español y en inglés (`apps/panel/src/sitio/legales.ts`): para qué son (soporte y arreglar fallos), que van ligados a la cuenta, que no son publicidad ni se venden y que se borran con la cuenta.
- **Prueba (rojo comprobado quitando el párrafo):** `apps/panel/src/sitio/legales.test.tsx`, «eventos de uso de Driver para soporte y diagnóstico».
- **Qué NO tocar:** si se agregan eventos nuevos en Driver (`api.hito`), se amplía este párrafo y la declaración de Play en el mismo trabajo; si se apagan, se avisa a Gerencia para retirar la declaración.
