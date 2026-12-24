## C-FONDO-PROPIO-GERENTE · los bolívares que pone el propio Gerente se anotan sin captura y nunca cuentan como dinero de Divoox (23 dic 2026, orden de Richard) — Venezuela, hoy solo Valencia · servidor, superadmin, panel del Gerente y ayuda interna

- **Qué se rompió:** en Valencia el Gerente no podía marcar pagado ningún retiro («Tu fondo para pagar no alcanza para este retiro») y el equipo no podía cargarle el fondo: la carga exige la captura del pago de Divoox. Los conductores esperaban desde hacía días.
- **Causa real:** el modelo suponía que los bolívares siempre los transfiere Divoox. En Valencia, por contrato, los pone el Gerente desde su cuenta: no existe un pago de Divoox ni una captura que subir.
- **Qué se hizo:**
  - En `POST /datos/admin/agentes/:id/libro`, caja `pagar`, `origen: 'propio'` (por omisión `'divoox'`): solo bolívares y nota obligatoria, sin captura. Clave `PROPIO-…` contra el doble toque (la referencia es única en la tabla).
  - Se reconoce por esa clave y por `captura` vacía. Sin tabla ni columna nueva: `captura` ya admite NULL, y es la misma idea que la `RECARGA-…` del saldo para vender. Una carga normal con una clave `PROPIO-` escrita a mano se rechaza.
  - **Solo en las ciudades de `ZONAS_FONDO_PROPIO`** (`apps/servidor/src/fondoBsGerente.ts`), hoy `VE-CAR-VALENCIA`. Va en código y no en un botón porque en las demás ciudades la captura es la única prueba de que Divoox pagó, y ningún ajuste por ciudad que ya exista significa esto. Agregar una ciudad necesita la orden de Richard. El servidor lo exige dos veces (la ruta y `anotarFondoBs`) y la ficha manda `fondoPropio: null` donde no aplica: el panel no muestra la elección.
  - **Tope por carga:** lo menor entre el máximo de la caja (`ANOTACION_BS_MAXIMA`) y el monto de la doble firma de la ciudad a la tasa de hoy. Por encima no entra; justo en ese monto espera la segunda firma, como siempre. Sin una tasa vigente según la regla del país no se anota.
  - `fondoBsDelGerente` separa `cargadoPropio`, `deDivoox` (lo que queda de Divoox; los pagos gastan primero lo de Divoox) y `propio` (la última carga la puso él). Usan esa separación: la tarjeta y el historial de la caja (quién lo anotó, cuánto, de quién es y por qué no hay captura), la alerta «tiene dinero en la mano», los fondos por firmar, «Todas mis zonas» y los avisos del Gerente.
  - Una devolución a Divoox no puede pasar de `deDivoox`.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/fondoPropioGerente.test.ts`: con el código de antes, la carga respondía 422 «Sube la captura» y el retiro, 409. El caso exacto: 100.000 Bs a 948,9664 entran directo y pagar 2 USD resta 1.897,93 Bs. Quitando la lista de ciudades, la ciudad no autorizada respondía 200.
  - `npx vitest run apps/panel/src/panel/fondoPropioGerente.test.tsx`: con las pantallas de antes no salía la elección, el historial decía «Carga de Divoox» y el Gerente leía «No uses dinero personal».
- **Qué NO tocar:**
  - no quitar la captura obligatoria de «Lo transfirió Divoox» ni la del pago a cada conductor (ahí queda la prueba del dinero);
  - no cambiar el prefijo `PROPIO-`: es lo que distingue de quién es el dinero;
  - no sumar `cargado` como dinero enviado por Divoox: para eso están `cargado − cargadoPropio` y `deDivoox`;
  - no dar esta opción al Gerente ni al Gerente de Operaciones.

### Registro de un aporte propio por el equipo de administración · 24 dic 2026

En **Saldo de Gerentes de Zona** verifica ciudad, gerente y movimientos recientes. Una sola persona registra el aporte. Si el dinero lo envió Divoox, sigue siendo obligatorio el comprobante bancario de esa transferencia.

```text
Valencia → Cargar saldo → Para pagar conductores
  → Lo pone el Gerente de su propia cuenta
  → monto en bolívares + nota + constancia interna si corresponde
  → Revisar → comprobar origen, destinatario y monto → Confirmar una vez
  → volver a abrir la caja → comprobar saldo, historial y constancia
```

- Perder la respuesta y reabrir el panel generaba una clave nueva. El borrador conserva la clave antes de enviar. Si no se puede guardar, se detiene el envío. Ante un duplicado hay que conciliar el historial y las firmas pendientes sin iniciar otro intento independiente.
- Una devolución simultánea podía gastar fondos propios. La sentencia de devolución comprueba la parte disponible de Divoox en el momento de registrar. Los pagos anteriores no se descuentan de depósitos futuros.
- La constancia es privada y opcional. Vincularla a la anotación administrativa, separada de la captura bancaria. Si se elige una constancia y falla la subida, detener el registro. Verificar el archivo desde el historial de la caja. El gerente y Operaciones no deben recibir el archivo, la nota administrativa ni su enlace.
- Reproducir con las dos suites de fondo propio, incluidos reintento tras recarga, fondos mezclados, carrera entre devoluciones, acceso al archivo y los seis retiros con rol de Operaciones. Base del cambio en `40537a2adfe`.
- Para suspender nuevas cargas, retirar la zona de la lista mediante Trenes conservando el historial, el origen de los aportes y la lectura privada. Nunca volver a una versión que trate estos fondos como dinero de Divoox.

La separación de la constancia y los reintentos quedó en `55ba82a9b39`. La revisión `2b42004f54e` protege el registro si se interrumpe la auditoría. Las pruebas de fallo intermedio cubren la carga directa y la solicitud de segunda firma. Verificar que una interrupción no deja un asiento sin constancia y que repetir el intento no duplica la carga.
