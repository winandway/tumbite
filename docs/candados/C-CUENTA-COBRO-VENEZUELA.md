## C-CUENTA-COBRO-VENEZUELA — la tarjeta «Dónde te pagan los pasajeros» habla de pago móvil en Venezuela (19 nov 2026) — Venezuela

- **Qué se veía:** la tarjeta se hizo para Yape y Plin y a los conductores de Venezuela les decía «Todavía no cargaste tu número» y «Cargar mi número», con una sola casilla «Teléfono y cédula del pago móvil».
- **Arreglo:** con solo pago móvil en el país, los textos son de pago móvil («Cargar mi pago móvil», «ve estos datos») y las casillas son banco, titular, teléfono (once cifras, empieza por 04) y cédula o RIF, por separado. Se guardan juntos como los ve el pasajero («0412-0000000 · V-00000000», `identificadorPagoMovil`). De la cuenta guardada se muestra el final del teléfono, nunca la cédula. Perú no cambia.
- **Pruebas:** `apps/repartidor/src/cobros/logica.test.ts`.
