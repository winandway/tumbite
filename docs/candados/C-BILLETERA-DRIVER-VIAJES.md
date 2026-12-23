## C-BILLETERA-DRIVER-VIAJES (22 dic 2026) — Driver y Gerente de Zona

Inicio enviaba al conductor a una billetera donde no podía comprar. El formulario vivía solo en Mi equipo y el color de marca hacía parecer una pérdida el dinero disponible.

- Inicio → Recargar saldo → Saldo para viajes → Comprar saldo. Los accesos usan verSaldoViajes. Se comparte RecargaPagoMovil con Mi equipo. El responsable se determina con recargaVisible. Sin datos de pago se explica la compra presencial. Ante un error se puede reintentar. Estados Unidos queda fuera del prepago y del pago móvil.
- Monto → datos del responsable → Ya pagué → referencia, banco y captura → solicitud. El Gerente verifica el abono antes de aprobar con PIN. Actualizar consulta el saldo del servidor. Nunca incrementar localmente al enviar ni cambiar la clave de venta por solicitud.
- Mis ganancias → Retirar desde 1 USD → En proceso. Mantener la cifra positiva en blanco sobre verde y el retiro en verde. El traspaso irreversible usa solo regalosPorCobrar, con confirmación. El saldo promocional nunca se retira.
- Comprobar con billetera/bolsillos.test.ts, piezas/saldoInicioLogica.test.ts y los recorridos agenteDivoox y regalosDivoox en ambos idiomas con datos locales nuevos. Dos aprobaciones de la misma solicitud de 5 USD deben llevar 15 a 20. Verificar el retiro apartado en la bandeja del gerente y que al pasar 0,50 USD ambos totales cambian por el mismo monto en sentidos opuestos.
- Revisión local identificable con `git log -1 --diff-filter=A -- apps/repartidor/src/billetera/bolsillos.test.ts`. No cambiar los módulos congelados del servidor ni confundir estos recorridos con una liquidación bancaria.

### Verificación en Android y sitio de pruebas del 22 dic 2026

La primera implementación fue 2b5035fde0. Localiza el cambio posterior con `git log --oneline --grep="corrige la billetera y la confirmación"`.

- La barra inferior de Driver conservaba el gráfico y abría informes. BarraInferior usa wallet-outline y wallet, con Billetera o Wallet. La clave interna ganancias se conserva para enlaces y pruebas. El título es Billetera. La pestaña Ganancias y el total de hoy conservan los informes.
- Después de aprobar, el mensaje fijo seguía pidiendo esperar. RecargaPagoMovil guarda el id que devuelve el servidor y busca ese mismo id en el historial al actualizar. Comprobar que el mensaje cambia a aprobado al acreditar, incluso con otro movimiento en el historial.
- La tasa se presentaba como actual aunque la fecha recibida fuera anterior. Mostrar la fecha de la tasa devuelta para la compra y el retiro, también en el panel de la zona. Nunca sustituirla por la del dispositivo.
- El panel pedía el motivo de rechazo al abrir una solicitud. Recargas solo muestra el motivo al elegir «No llegó». Cancelar vuelve a las dos opciones. «Sí llegó» exige PIN.
- Repetir bolsillos.test.ts, recargasPagoMovil.test.tsx y Retiros.test.tsx, más los recorridos agenteDivoox, regalosDivoox y redisenoDriver de registro. En la app instalada revisar el margen de los tres botones Android, el comprobante del retiro y los totales después de volver a abrir la billetera. Usar solo cuentas de ensayo. Ver VERIFICAR-PAGOS.md.
