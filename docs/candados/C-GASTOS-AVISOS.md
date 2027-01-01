## C-GASTOS-AVISOS · el equipo se entera antes del cobro, una sola vez por evento (1 ene 2027, Richard: cobros sorpresa) — todos los países · servidor

- **Qué se rompió:** nadie avisaba que un servicio iba a cobrar, que un saldo se acababa o que una tarjeta no había pasado.
- **Qué se hizo:** la tarea del reloj `gastos_proveedores` (cada hora, minuto 52, solo en la central) lee a los proveedores y avisa (`gastosAvisos.ts`): 50, 80 y 100 % del tope, tres días antes de un cobro, un día al doble de lo normal (con cinco días de historia y desde 1 USD), saldo prepago bajo y pago rechazado. Correo a quien recibe «dinero»; lo urgente también por SMS. La lista sale de `atenciones()`, la misma que pinta la pantalla.
- **Una vez por evento:** la marca es una fila de `contadores` (`gasto-aviso:…`), puesta ANTES de enviar. El tope guarda el nivel y vale por mes. Saldo y pago se vuelven a armar solo cuando el proveedor contestó y ya está bien. Si no le llegó a nadie, la marca se devuelve y se intenta la hora siguiente.
- **Pruebas (cada una vista en ROJO):** `gastosAvisos.test.ts`; `reloj.test.ts` cuenta sus dos filas por hora.
- **Qué NO tocar:** solo avisa; nunca frena un envío, paga ni recarga. En pruebas lee pero no avisa (usa las mismas llaves y repetiría cada aviso).
