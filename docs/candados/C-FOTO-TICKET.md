## C-FOTO-TICKET: foto del ticket del restaurante en el pago en el local (19 oct 2026)

- `POST /datos/repartidor/pedidos/:id/foto-ticket` (después de registrar el pago en el local), guardada en el almacén privado; columna `pagos_local.ticket_clave` (en `COLUMNAS`); `GET /datos/pedidos/:id/evidencia/ticket` para el repartidor, el dueño del restaurante, el cliente y soporte. Botón «Tomar foto del ticket (opcional)» en la app del repartidor.
- **Prueba (en rojo comprobado):** `internacional.test.ts`, «foto del ticket».
