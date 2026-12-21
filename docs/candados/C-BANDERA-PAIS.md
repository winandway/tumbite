## C-BANDERA-PAIS (21 dic 2026) — Modo destino

Cada encendido consumía uno de dos usos aunque no llegara una oferta. El valor inicial ahora es 10. En el panel, Viajes → Modo destino y regreso a la ciudad base por país → País → Modo destino · usos diarios de la banderita → Guardar los números. Admite enteros de 1 a 100. El ajuste se guarda en config central con clave modo_destino_usos:PAIS y auditoría. Los paneles anteriores que omitan el campo conservan el valor.

Activar → aceptar la primera oferta → descontar una vez → mantener el filtro hasta llegar o apagar. Al apagar antes de aceptar, el saldo queda intacto. Se conservan los usos históricos del día local. En modoDestino.ts, contarUsoDestino registra el uso y marca uso_contado en un lote atómico solo para destino activo sin contar. Mantener separada la cuota de regreso. Llamar solo con operación tomada o pedido aceptado tras validar el regalo. No descontar al guardar la dirección ni en reintentos.

Pruebas en rojo con el código anterior y en verde con el cambio en modoDestino, modoDestinoRevision, regresoPasajero y RegresoPanel. Verificar diez activaciones, concurrencia, bloqueo de la siguiente, nueva fecha local, permisos y cambio de país. Referencia de Git por asunto único «feat(driver): diez usos de bandera por país y descuento al aceptar».
