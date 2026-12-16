## C-REGALAR-PEDIDO (2 nov 2026) — todos los países

- **Qué es:** «Enviar como regalo» en el carrito (como «Send as a gift» de DoorDash y Uber Eats): nombre, celular y mensaje de quien recibe; se paga con el cobro normal.
- **Cómo funciona:** columnas `pedidos.para_nombre`, `para_telefono`, `para_mensaje` por `COLUMNAS`. El servidor exige un celular válido (`telefonoE164`) y rechaza el regalo en «Recoger». A las notas se suma «Regalo para <nombre>» (nunca el celular). Al pagarse, `avisoDeRegalo` crea un enlace de seguimiento compartido (sin dirección ni dinero) y manda el SMS; si el SMS no está encendido en ese país, no sale y el cliente comparte el enlace desde su pedido.
- **Prueba:** `apps/servidor/src/regalarPedido.test.ts` (en rojo sin la validación del celular).
- **Qué NO tocar:** el celular de quien recibe no se muestra al restaurante ni al repartidor.
