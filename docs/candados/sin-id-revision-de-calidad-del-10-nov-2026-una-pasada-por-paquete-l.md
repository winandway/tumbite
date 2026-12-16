## Revisión de calidad del 10 nov 2026 (una pasada por paquete): lo que se corrigió — todos los países

- **Flota propia y cobro directo:** el despacho de flota propia ahora aplica el mismo filtro de saldo que la aceptación (`conSaldoParaDirecto`), para no ofrecer un pedido en efectivo que después no se puede aceptar. El reparto del dinero con flota propia sigue siendo decisión de Richard.
- **Flota propia, invitaciones:** invitar exige que la flota esté disponible en ese entorno (409 en producción), hay un tope de 30 invitaciones por restaurante cada 24 horas, e invitar otra vez a la misma persona reemplaza la pendiente. Aceptar exige que siga pendiente. Deuda anotada: la coincidencia por celular no exige celular verificado (igual que en Flex).
- **Cancelar un pedido listo:** al aprobar se avisa también al repartidor asignado (`avisarAlRepartidor`), y un índice único impide dos solicitudes pendientes del mismo pedido.
- **Lista de espera:** la sesión reemplaza al escudo web solo para anotar el correo de la propia cuenta; en la app, con la cuenta abierta, el aviso va siempre al correo de la cuenta.
- **Cámara web:** si se cierra la ventanita mientras el navegador pide el permiso, la cámara se apaga al llegar el permiso.
- **Comanda e impresora (COMANDA-8N-r):** cada envío a la impresora se comprueba y tiene tiempo límite de 8 segundos (si no responde, la comanda cae a la impresión del navegador), y los acentos «sueltos» de un texto pegado salen como su letra. Límite: no se probó con una impresora física.
- **Consentimiento de SMS (b099e59):** visto bueno; además, al cambiar el celular el permiso no pasa al número nuevo.
- **Pruebas nuevas:** en `flota.test.ts`, `disponibilidad.test.ts`, `smsConsentimiento.test.ts`, `escpos.test.ts` y `comanda.test.tsx`.

- **C-DISPONIBLE-MUNDO, ajuste del 10 nov tras verlo en vivo:** la zona interna «Novi (pruebas)» salía en la lista pública de ciudades (también en la frase «Ya estamos en» que ya existía). `/datos/disponibilidad` y `/datos/cobertura` ya no anuncian zonas cuyo nombre lleva «(pruebas)» o «(test)»; la zona sigue funcionando para el equipo. Prueba en `disponibilidad.test.ts`, comprobada en rojo. No se tocó ningún dato de producción.
