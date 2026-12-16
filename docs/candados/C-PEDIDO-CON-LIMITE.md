## C-PEDIDO-CON-LIMITE (27 oct 2026)

- **Qué se rompió:** en el sitio de pruebas una petición del panel quedó sin respuesta; la pantalla del superadmin se quedó cargando y el recorrido de Comida esperó «la red quieta» hasta agotar sus 15 minutos (dos corridas seguidas).
- **Arreglo:** el cliente común (`packages/compartido/src/api.ts`, `pedir`) corta a los 30 segundos (`TIEMPO_PEDIDO_MS`) y lo cuenta como «sin conexión» (estado 0), con lo escrito intacto. El recorrido ya no usa `networkidle`: espera a que desaparezca el formulario de entrar.
- **Prueba:** `api.test.ts` («una respuesta que nunca llega se corta a tiempo»), comprobada en rojo.
- **No tocar:** no volver a `waitForLoadState('networkidle')` en el panel (consulta cada pocos segundos).
