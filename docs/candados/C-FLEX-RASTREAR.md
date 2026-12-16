## C-FLEX-RASTREAR (31 oct 2026, LG3, pedido de Richard) — todos los países

- **Qué es:** en la app del cliente, «Mis paquetes» → «Rastrear un paquete» (también desde Envíos → «Espero un paquete»): se escribe o se escanea el número de seguimiento (DVX…). `POST /datos/v1/flex/mis-paquetes/seguir`: si el envío es para esa persona (su correo o los últimos 7 dígitos de su teléfono coinciden), queda vinculado a su cuenta y aparece completo con su ubicación; si no, lo sigue solo con el estado público (tabla `paquetes_seguidos`, sin dirección ni nombres). Los avisos push de cada paso llegan también a quien lo sigue (`avisarDestinatarios`).
- **Seguridad:** con solo el número nadie ve la dirección ni el nombre de otra persona.
- **Prueba:** `apps/servidor/src/flex/rastrear.test.ts` (comprobada en rojo) y `clienteEnviosTestflight.test.ts`.
