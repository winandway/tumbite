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

### Lectura de comprobantes · 22 dic 2026

Antes había que transcribir los datos después de subir la captura. Ahora el navegador y el lector integrado de Driver usan Tesseract desde /lector/ en el propio sitio. El procesamiento se hace en el dispositivo. La foto sigue el envío normal a Divoox. Solo se sugieren valores con etiquetas reconocibles y sin conflicto. Se conserva la entrada manual. El Gerente verifica el abono en el banco y confirma por separado.

Conservar la copia de los archivos del motor en el build del panel. Comprobar con comprobante.test.ts, Retiros.test.tsx y el recorrido agenteDivoox en español. Este adjunta una captura simulada, comprueba la sugerencia, edita la referencia, envía y exige que dos aprobaciones acrediten una sola vez. No usar el reconocimiento como autorización ni como fuente del monto a acreditar.

En 89888ae590 se incorporó la lectura. En Android, el servidor puede responder con 307 de /lector/movil.html a /lector/movil. El puente WebMessageListener devuelve el origen sin la ruta. Aceptar ese origen exacto solo después de verificar la página y pasarle la imagen. La navegación sigue limitada a esas dos rutas. Probar rutaLector.test.ts y la lectura desde el dispositivo.

La verificación de a8bbcb6613 encontró que el filtro de mensajes ocultaba también el resultado del retiro a banco. Mantener el aviso verde y la línea de error en Billetera, sin duplicar invitaciones ni ajustes de otros módulos. Comprobar billeteraMensajes.test.ts y recorrido.spec.ts en ambos idiomas. Al cambiar las guías regenerar el índice de Camila con node scripts/camila/generar-docs.mjs.

### Permiso de cámara para comprobantes · 23 dic 2026 UTC

La opción Tomar foto de la recarga permite fotografiar un comprobante. El aviso de cámara de iOS omitía ese uso. Mantener el texto inglés en infoPlist y en cada complemento, y el español en idiomas/es.json. Conservar los usos de pedidos, códigos e identidad. La prueba permisoComprobante.test.ts falló con el texto anterior. Verificar ambos idiomas al abrir la cámara desde Comprar saldo por primera vez en el paquete firmado. Localizar el cambio con git log --diff-filter=A -- apps/repartidor/src/grandes/permisoComprobante.test.ts.

### Diagnóstico de lectura nativa · 23 dic 2026 UTC

En la 170 Android se adjuntó la imagen y se ofreció entrada manual de inmediato, aunque la misma imagen se leyó en navegador. No atribuir ese caso a una causa concreta sin registro del dispositivo. La prueba rutaLector.test.ts reprodujo en rojo el rechazo del origen HTTPS con barra o puerto estándar. El código nativo de FileReader también permite application/octet-stream, que antes se descartaba sin examinar los bytes.

La app reconstruye el tipo de JPEG, PNG o WebP desde la cabecera de los bytes y verifica la página propia antes de enviar la imagen. Solo después de inyectar permite el origen exacto de Android o la ruta del lector. Llama a leerPagoLocal con respuesta de texto o error identificable, conserva el ingreso manual y separa eventos de lecturas sucesivas. No registrar datos del comprobante, la imagen, direcciones ni texto reconocido. Buscar [lector-pago] en el registro del dispositivo y billetera:comprobante en errores de app. Comprobar foto y galería, imagen ambigua, entrada manual y desconexión. Repetir con la misma captura simulada en la vista previa aislada. El navegador no acredita la prueba nativa. Localizar el cambio con git log -S'solicitudLector' -- apps/repartidor/src/grandes/rutaLector.ts.

### 23 dic 2026 · Continuidad de la recarga y retiro

Al cambiar de pestaña se desmontaba la recarga y se perdían los datos. Inicio conserva en memoria la referencia del adjunto y los campos para las dos entradas. Al enviar con éxito, descartar o cambiar de cuenta se invalida también cualquier respuesta tardía. En el teléfono, el llavero seguro conserva por 30 minutos solo cuenta, monto, moneda, banco, referencia y vencimiento. Nunca guardar la foto ni su identificador. Tras reiniciar, volver a adjuntar y comprobar el monto contra la tasa actual. Se borra al cerrar sesión o cambiar de cuenta. En web solo memoria. Probar también cierre forzado y reapertura.
Tras pedir retiro o pasar ganancias a saldo, la oficina vuelve a consultar el disponible. Los bolívares del retiro usan textoLocal para evitar el formato regional incorrecto de Android en inglés.
Repetir borradorRecarga.test.ts y borradorSesion.test.ts. En la vista aislada, adjuntar, corregir, salir y volver, descartar y verificar vacío. Comparar Bs. 4,744.83 en inglés y Bs. 4.744,83 en español. Revisar oficina inmediatamente después del retiro. Sin cambio en las operaciones de dinero. Pendiente de prueba nativa final.

### Corrección de Driver por mercado · 23 dic 2026

La versión 174 interponía el selector de informes y el panel general del banco. El país viene de saldo-prepago del conductor. Nunca se deduce del idioma, GPS ni moneda. Para identificar el cambio, usar `git log -1 --diff-filter=A -- apps/repartidor/src/billetera/Portada.tsx`.

- Venezuela abre Billetera → Mis ganancias | Saldo para viajes. Los informes siguen accesibles al pie. El ojo oculta importes. La cuenta del responsable solo se enseña si está disponible. Con servicio apagado, sin zona, responsable, pago móvil o saldo para vender, consultar disponibilidad o soporte. No mostrar el formulario de envío. La confirmación del Gerente sigue siendo obligatoria.
- El detalle opcional de saldo para viajes pide actividad=1. Solo Venezuela, últimos 100 movimientos del prepago de la sesión, país y moneda. La reserva ya debitada se identifica como comisión solo con cobro coincidente. No sumar las dos patas. Si falta la nueva respuesta se mantienen las cargas anteriores. No cambiar el libro ni calcular saldo en el celular.
- Estados Unidos abre Billetera → Conectar mi cuenta bancaria → Stripe Connect mediante el puente autenticado. No abrir el alta para retiros locales. Al volver se consulta el estado. Usar retiroMinimo compartido con el servidor y exigir retiros habilitados y confirmación del importe.
- Repetir mercados.test, AltaCobros.test, carroCircuito y agentes, luego agenteDivoox, regalosDivoox y recorrido locales en ambos idiomas. En regalosDivoox el comprobante desaparecía al remontar el formulario de retiro. Se refresca mediante revision conservando el traspaso. Probar también con dispositivos y métodos reales antes de anunciar.

**Segunda revisión, sobre 164e7519fd.** La ciudad por defecto no acredita un país de cobro. La pregunta mercado=1 del panel solo consulta la zona real y el país de la sesión. Driver recibe los mismos campos con actividad=1. Ambos exigen ciudad confirmada y país US para Stripe. No usar el idioma ni asumir Miami. El listado cruza únicamente los 100 movimientos seleccionados antes de identificar cobros. En una interrupción de red se conserva la última lectura con aviso y reintento. El traspaso sigue accesible aunque no se pueda consultar el retiro. Repetir agenteDivoox con las respuestas simuladas de fallo, revisar los dos idiomas y las filas estrechas. El identificador de esta revisión se obtiene con `git log -1 --grep='conservar la billetera'`.

Al regresar al inicio, su lectura ligera conserva el país de cobro y la confirmación de ciudad del mismo mercado. Sin comprobar el mercado, el banco espera la lectura ampliada. Si esta falla se ofrece reintentar. El ojo debe ocultar también el ajuste negativo, el historial en bolívares y las capturas. El recorrido de Gerente espera inicio-cuenta-cargada y comprueba cabecera-titulo antes del cobro en efectivo.

### C-DRIVER-EMULADOR · 23 dic 2026 · corrección cd2403131e

- Un viaje de 8 USD figuraba arriba y el detalle decía cero entregas. El detalle solo leía pedidos y viajes cobrados en mano. Inicio y Ganancias ahora comparten el periodo local, los movimientos acreditados y el cobro en mano. La planilla detalla los pedidos, nunca se vuelve a sumar. Una carrera con abono parcial sigue siendo una sola. La tarjeta anual es solo de pedidos.
- En Venezuela se muestra el cobrado bruto y se explica el descuento aparte en Saldo para viajes. Conservar C-GANANCIAS-EN-MANO. Nunca deducir de nuevo la comisión, mezclar monedas ni tomar el saldo disponible como ganancia del día.
- Sin lectura de fondos o ganancias, Inicio muestra guiones. Un error al leer retiros ofrece Reintentar. Si había un retiro pendiente o se perdió la respuesta tras solicitarlo, Consultar estado vuelve a leer, sin repetir el envío. El comprobante bancario es de la pantalla de retiro y caduca. El historial conserva el estado real.
- Cerrar compra cambia el signo más por una equis. Al volver se vuelve a verificar la ciudad incluso dentro del mismo país. No heredar la validación porque los países coincidan.
- Repetir en el recorrido local billeteraEmulador.spec.ts y agenteDivoox.spec.ts. Los siete casos fallaron en ca19e5b434. Comprobar el día mixto de 17 USD en ambos idiomas y una sola solicitud tras cortar la respuesta del retiro. resumenPeriodo.test.ts cubre el abono parcial y dos monedas. Repetir en Driver instalado antes de distribuir. El alcance y la prueba de dinero pendientes están en VERIFICAR-PAGOS.md.

#### Revisión del desglose y el límite del historial · 23 dic 2026

Localizar con `git log --grep="evita duplicar devoluciones en el informe de Driver"`. Las devoluciones de un traspaso (`saldo_a_ganancias`) se ven en movimientos sin sumarse como ingreso. Las propinas posteriores (`propina_extra`) se incluyen en propinas. Se conservan base y bonos por pedido y en el resumen cuando concuerdan con lo acreditado. Si una lectura de ganancias falla sola, se repite tras 5, 10, 20, 40 y como máximo cada 60 segundos. Ningún envío de dinero se reintenta.

Con 100 filas cuya última fecha cae dentro del periodo, Inicio, el informe y la tarjeta del mes advierten que la cifra es parcial. El resumen mensual y su aviso usan el mismo mes local del teléfono. La prueba del navegador usa 100 carreras de 3 USD. Aún falta un total histórico calculado por el servidor. La referencia única de la devolución es `deuda-viaje:<id>:anulada`. El servidor traduce esa referencia al origen `anulacion_cancelacion` en un cambio separado. Driver no recibe la referencia. Nunca inferir el origen por coincidencia de importes. Verificar además plural.test.ts, tono.test.ts y la vigencia de las guías de Camila.

#### Traspasos, efectivo y retiros del mes · 23 dic 2026

Ubicar con `git log --grep="aclara traspasos y retiros de Driver"`. El mismo origen contable `regalo_a_saldo` sirve para traslados voluntarios. No garantiza que una promoción financiara la carrera. La billetera, el nombre compartido del movimiento y el resumen usan una descripción neutral. Los retiros del mes incluyen las solicitudes pendientes. El máximo en efectivo se toma del servidor y se explica el redondeo a billetes enteros cuando corresponde. Elegir el banco de origen borra solo el aviso de banco faltante, sin tapar otros errores.

En el recorrido local, verificar el traspaso de 1,50 USD, la solicitud de 2,00 y un máximo de 1,00 en billetes con 1,50 disponibles. En agenteDivoox, primero intentar enviar sin banco, elegirlo y comprobar que el aviso se va sin enviar. Repetir en el emulador. No se cambian los importes, las reglas de cobro ni las plantillas de avisos del servidor.

#### Anulaciones, mes parcial y límites de efectivo · 23 dic 2026

Ubicar con `git log --grep="distingue anulaciones y límites de efectivo"`. Una devolución por anulación inflaba el total de 14,00 a 15,50 USD. Cuando llega el origen explícito, Movimientos dice «Te devolvimos el cargo de una cancelación». La devolución no cuenta como ingreso nuevo en Inicio, el desglose ni el mes. Tampoco deshace un traspaso. Con el servidor anterior, un ajuste positivo sin origen conserva su comportamiento y falta verificar el origen en la respuesta integrada.

Con 100 movimientos del mismo mes, abrir Billetera y verificar el aviso parcial sobre el importe. Con 14 USD de ganancias, mínimo de 2 y máximo de 1 por los límites del punto o del día, verificar que se explica el límite sin pedir más ganancias. El servidor comunica el máximo conjunto. En dólares con centavos, abrir el formulario y verificar que la explicación de billetes enteros aparece una sola vez. Las pruebas son `billeteraEmulador.spec.ts`, `resumenMes.test.ts` y `resumenPeriodo.test.ts`. No cambiar el saldo ni los límites para ajustar estas cifras.

#### Primer toque en Retirar mientras llega Pago Móvil · 23 dic 2026

En 8d7998f41f, el botón durante la primera consulta disparaba otra lectura y se perdía el toque. La traza de la tanda 2 de 51388270210 confirmó dos consultas separadas por 46 ms. Reproducido en rojo con la primera respuesta detenida en `billeteraEmulador.spec.ts`. El componente guarda únicamente la intención de abrir el formulario. Al recibir el estado, aplica los mismos controles que al tocar después de la carga. Un error de lectura descarta la intención. Nunca queda pendiente una solicitud de dinero.

Probar con y sin un retiro en curso. Verificar una sola lectura y cero envíos. Al liberar la respuesta aparece el banco o el estado pendiente, respectivamente. Mantener además el corte tras el envío de `agenteDivoox.spec.ts` y comprobar un solo retiro. El arreglo está en el mismo cambio de límites de efectivo.

Al terminar la lectura de Pago Móvil también se perdían el formulario y el importe escrito en Pasar a mi saldo. El componente cambiaba de posición. Conservar su identidad con la clave estable `pasar-saldo` de Inicio. El recorrido abre el traspaso mientras la lectura sigue detenida, elige 5,00 USD, abre Cobrar en efectivo y comprueba que ambos formularios y los 5,00 siguen ahí después de recibir la respuesta, sin envíos. Probar además cerrar y volver a abrir Comprar saldo durante la consulta. Con Inicio sin datos, la tarjeta muestra «Actividad» o «Activity» con guion para no atribuir entregas a un conductor de viajes.

#### Red y lectura de comprobantes · 23 dic 2026

Localizar el cambio con `git log --grep="recupera la billetera y avisa al perder señal"`. Está en la rama de ensayo de Driver. Repetir en la versión instalada antes de informar disponibilidad.

- Inicio seguía indicando que recibía ofertas sin señal. El estado visual usa la señal de ubicación y las lecturas de ofertas y estado. Probar con un servicio conectado y sin viaje, en la hoja corta y en la completa. Al cortar la red se debe ver «Sin conexión» y «No estás recibiendo ofertas». Al regresar vuelve el indicador. Nunca apagar el servicio, confirmar un paso o mover el deslizador por este aviso.
- Al entrar en Billetera sin red quedaban fijos los avisos de saldo y retiros. Las lecturas de fondos, actividad y retiro por Pago Móvil usan el sondeo común hasta recuperar la primera respuesta. La espera crece hasta un minuto, se reactiva al recuperar red o primer plano y se cancela al salir. Una consulta simultánea del mismo recurso y contexto comparte el resultado. Separar zonas y revisiones. Mantener el último importe, la edición y la comprobación de un retiro incierto. No incluir ninguna escritura en el reintento.
- En Comprar saldo, al adjuntar el comprobante se puede escribir mientras se lee. Verificar que, si la lectura falla, la referencia escrita permanece y se explica cómo completar los datos a mano. La carga de la imagen y el envío a revisión conservan sus controles. El lector local distingue tiempo-lectura, carga-motor (inicio del motor o del diccionario) y motor-error (procesamiento). La app acepta solo códigos conocidos. Nunca registrar la imagen, el texto ni la excepción del proveedor.
- La caché de Tesseract del navegador guarda solo el diccionario público, bajo la clave divoox-lector-eng-4-best-int. Si se sustituye el diccionario de lector.mjs, cambiar también esa clave. El motor sigue sujeto a la caché HTTP de cada dispositivo. No se garantiza su persistencia. No cambiar el verificador de servidor.
- Ejecutar los casos T8, T9 y C064 de e2e/recorrido/billeteraEmulador.spec.ts en local y las pruebas de recuperarLectura.test.ts. En T9 abrir Pasar a saldo, seleccionar todo, recuperar la red y comprobar que permanece el monto sin ningún envío. Para el lector, impedir la segunda descarga del diccionario y leer de nuevo una imagen de ensayo tras recargar la página. El servidor web y la compilación de Driver deben llevar sus respectivas partes.

#### Al cambiar de bolsillo · 23 dic 2026

La corrección 36431abdda cubría la apertura. Al pasar a Saldo para viajes, cargarPrepago todavía ejecutaba una consulta separada que podía quedar en error. Localizar el ajuste con `git log --grep="recupera el saldo al cambiar de bolsillo"`. En la billetera, los cambios de pestaña y las actualizaciones tras una operación vuelven a usar la lectura recuperable de actividad. Cuando una lectura empezó antes de la operación se espera su cierre y se solicita una nueva. Fuera de la billetera se conserva la lectura de Inicio.

Comprobar ambas rutas. En billeteraEmulador cortar solo la lectura de actividad al tocar Saldo para viajes, devolver la conexión y observar la recuperación sin pulsar nada. En agenteDivoox mantener el corte hasta ver el botón Reintentar, restablecer la respuesta, tocar el botón y comprobar que llega un saldo válido. Una falla aislada podía desaparecer antes del toque. Conservar también la prueba de respuesta perdida después del retiro, que exige un único envío.

### Ganancias después de un retiro o traspaso · 23 dic 2026

En `12079f4467`, si la consulta iniciada al abrir la billetera seguía en curso al confirmar el movimiento, la carga posterior podía compartir esa misma respuesta. La pantalla conservaba el importe retirable anterior. Se reprodujo en ambos recorridos con 12,00 USD.

- En `Inicio.tsx`, `cargarTrasMovimiento` espera a que la consulta anterior termine, incluso si falla, y vuelve a cargar. Se usa tras retiros y traspasos desde Inicio, Mis ganancias e informes, incluidos los avisos de Pago Móvil y efectivo. Conservar la lectura compartida para consultas simultáneas normales. Nunca reintentar el envío de dinero.
- En `billeteraEmulador.spec.ts`, retener la lectura al abrir Mis ganancias, confirmar una sola operación y soltar la lectura. Comprobar 0,00 USD al retirar todo y 7,00 USD al pasar 5,00 al saldo de viajes. Exigir una lectura nueva y un único envío.
- Localizar el cambio con `git log -1 --format=%H --grep="relee las ganancias después de retirar o pasar a saldo"`. Sin cambios en el cálculo del servidor, el destino del dinero ni la posibilidad de retirar el saldo para viajes.

## C-TRASPASO-UNICO

El 23 dic 2026 se reprodujo en la base local un traspaso parcial duplicado cuando el servidor confirmó la operación y Driver perdió la respuesta. El segundo envío generaba un identificador nuevo. Con fondos suficientes, el límite de saldo permitía ambos descuentos. La pantalla tampoco avisaba de una lectura antigua después de un retiro.

- En `pasarASaldo/traspasar.ts` se guarda antes de enviar una clave por cuenta, moneda e importe. Se bloquea el doble toque en curso. Un fallo de almacenamiento antes del envío lo impide. La clave pendiente se recupera al reabrir. No hay reenvíos automáticos. Solo se elimina al confirmar el monto. La consulta de fondos fallida deja visible el aviso y el reintento.
- En `rutas/saldoConductores.ts` y `saldoConductores.ts`, las peticiones con clave exigen monto exacto. La misma clave y conductor determinan un identificador estable de carga, pago y ajuste. El libro tiene referencia única. Conservar el lote atómico y las comprobaciones de disponibilidad. Devolver la confirmación anterior aunque ya no queden ganancias. Los clientes sin clave no cuentan con esta protección.
- Probar en `rutas/saldoCliente.test.ts` la respuesta perdida, dos envíos simultáneos, importe cambiado y saldo agotado. En `traspasar.test.ts` comprobar cuentas, monedas, doble toque y reapertura. En `billeteraEmulador.spec.ts` simular la respuesta perdida y el fallo de lectura tras un retiro. Antes de corregir, el saldo en el servidor fue 214 en vez de 264 centavos y faltaban los dos avisos en Driver web.
- Localizar el cambio con `git log -1 --diff-filter=A --format=%H -- apps/repartidor/src/pasarASaldo/traspasar.ts`. No habilitar retiros de recargas. La prueba de la app instalada y la conciliación real siguen pendientes.

El cambio base fue `0d3f2c609d`. La revisión agregó una barrera antes de los dos lotes en `saldoCliente.test.ts`. Cambiar temporalmente el identificador del ajuste por uno nuevo dejó 214 en vez de 264 centavos y una sola acreditación al prepago. La prueba detecta esa diferencia aunque ambas consultas iniciales hayan leído el mismo importe. Los tres mensajes de error se comprueban en inglés, incluido el máximo disponible devuelto cuando cambia el saldo.
