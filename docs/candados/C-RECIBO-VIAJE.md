## C-RECIBO-VIAJE · El recibo de viaje que se entrega al pasajero: una sola pieza y solo si lo pide (25 dic 2026, pedido de los clientes, orden de Richard) — todos los países · servidor, web, Divoox y Driver

Incluye C-RECIBO-UNA-SOLA-PIEZA y C-RECIBO-SOLO-SI-LO-PIDE. Estudio: `docs/investigaciones-rea/2026-12-25-recibo-de-viaje.md`.

- **Qué faltaba:** el recibo solo se veía dentro de la app. Los clientes pedían llevárselo: una nota de pago con el logo, que no es factura, por correo, para imprimir, o entregada por el conductor.
- **Qué se hizo (paso 1):**
  - **Una sola pieza** (`packages/compartido/src/reciboViaje.ts`): `reciboParaMostrar` arma lo que dice el recibo (desglose, total, regalo y saldo en verde, lo pagado de verdad, en mano en moneda local, datos del viaje, la leyenda «Este recibo no es una factura fiscal.»). De ahí salen la página pública (`/receipt/<código>`, `apps/panel/src/sitio/ReciboViaje.tsx`), el PDF vertical con logo (`apps/servidor/src/recibo/reciboPdf.ts`), el correo y el texto para impresora de 58 mm (`reciboComoTexto`, 32 letras por renglón; la impresora es el paso 3). Los números salen de `recibo()` de `viajesHistorial.ts` (C-VIAJES-HISTORIAL): nadie recalcula.
  - **Solo si lo pide** (`apps/servidor/src/rutas/reciboViaje.ts`): al terminar el viaje no sale ningún correo si el pasajero no lo eligió. La app pregunta «¿Quieres tu recibo?» («Por correo» o «No, gracias», con «Recordar mi elección»); la elección se cambia en Cuenta. Un solo correo por viaje (`recibos_envios`); si el envío falla, la marca se quita para poder reintentar. Excepción por país: donde el perfil lleva `reciboPorCorreoSiempre` (Estados Unidos: la ley de Michigan, MCL 257.2135, exige transmitir un recibo electrónico) el correo sale siempre y no se pregunta.
  - **Enlace del recibo** (`recibos_enlaces`): un código largo y secreto por viaje, vence a los 90 días, página sin indexar. Lo usan el botón del correo, «Compartir» y el código QR de Driver.
  - **Driver** (`apps/repartidor/src/viajes/EntregarRecibo.tsx`): «Entregar recibo» en «Viaje terminado» y en «Mis viajes» muestra el código QR o comparte el enlace. El conductor nunca recibe el correo ni el celular del pasajero.
  - Tablas nuevas sin claves foráneas (`recibos_preferencia`, `recibos_enlaces`, `recibos_envios`); se borran con la cuenta (`borrarCuenta.ts`).
  - **El recibo dice lo cobrado de verdad.** Su total es el total final del viaje (precio + espera de la recogida y de las paradas + una cancelación anterior del pasajero), con «Tiempo de espera» y «Cancelación de un viaje anterior» en su propio renglón para que el desglose sume. Antes «Mis viajes» mostraba el precio cotizado; se corrigió para la app, la lista, la página, el PDF y el correo.
  - **El correo sale con las cuentas cerradas.** `reciboAlTerminar` corre al final del cierre (total final, regalo, saldo y lo cobrado en bolívares ya definitivos) y en segundo plano; si «terminar» se repite, se reintenta. Si el envío falla, la marca se quita y la app lo vuelve a pedir donde el recibo es obligatorio.
  - **El enlace nunca queda muerto.** Vence a los 90 días de creado; al pedirlo otra vez se renueva con un código nuevo. Lo público lleva solo el número corto del viaje, sin el id interno ni el código del regalo.
  - **Un solo correo por viaje, dicho con verdad.** El segundo toque de «Enviar a mi correo» responde «ya te lo enviamos», no promete otro envío.
  - **El enlace secreto no sale de Divoox (C-ENLACE-SECRETO-NO-SALE).** Las páginas que se abren con un código secreto (ticket, viaje o pedido compartido, ubicación del repartidor, recibo de viaje, entrega, contrato, invitaciones personales y voto de precios) viven en UNA lista, `RUTAS_CON_ENLACE_SECRETO` de `apps/servidor/src/seguridad.ts`. De ahí salen tres protecciones: no se indexan, no cargan el píxel de Meta y responden `Referrer-Policy: strict-origin`, para que tocar un enlace del menú no mande la dirección secreta a la portada (solo viaja el origen). El detalle y las páginas con el código después del «?» están en C-ENLACE-SECRETO-NO-SALE. La página del recibo lleva además la misma orden dentro. Lo halló el dueño del módulo web en dos revisiones; en tres revisiones; el arreglo cubre también las páginas que ya existían, y el pedido compartido y la ubicación del repartidor dejaron de cargar el píxel. «/join/<código>» es público y sí se mide.
  - **Camila no confunde «recibo» con «recibir».** El buscador de guías separa «mi recibo del viaje» (la nota) de «no recibo carreras» (el verbo). Sin eso, la guía del recibo le ganaba a las preguntas de conexión de los conductores.
  - **La página dice la verdad cuando falla.** Enlace vencido: lo dice. Carga caída: «No pudimos cargar el recibo» con «Intentar de nuevo», nunca el texto crudo del error.
- **Hallazgos del revisor de calidad (25 dic), ya corregidos:** total cotizado en vez del final; correo antes de cerrar cuentas; enlace muerto en viajes de más de 90 días; «enviado» falso en el segundo toque; la preferencia ofrecía «No recibirlo» donde es obligatorio.
- **Cómo comprobar (vistas en ROJO):** `npx vitest run apps/servidor/src/rutas/reciboViaje.test.ts packages/compartido/src/reciboViaje.test.ts apps/panel/src/sitio/ReciboViaje.test.tsx --coverage.enabled=false`. En rojo al quitar el filtro de «solo si lo pidió» (sale correo sin pedirlo), al quitar la marca de un solo envío (dos correos), al poner lo pagado en el renglón del total, al medir la página del recibo, al dejarle la política de referente normal (diez pruebas), al mandar el correo antes de cerrar las cuentas (falta lo cobrado en bolívares) y al usar el precio cotizado como total (falta la espera). Pantallas: candado visual, casos «Recibo de viaje».
- **Qué NO tocar:**
  - No mandar el recibo por ningún canal sin que el pasajero lo haya elegido, salvo el país que lo exige por ley en su perfil.
  - No volver a usar el precio cotizado como total de un viaje terminado, ni mandar el correo antes del cierre de cuentas.
  - No sacar `/receipt/` de `RUTAS_CON_ENLACE_SECRETO`, no volver a listas separadas para esas páginas, ni quitar la regla de «recibo» del buscador de Camila.
  - No armar el recibo en otra parte (ni el PDF, ni el correo, ni la impresora): todo pasa por `reciboParaMostrar`.
  - No darle al conductor el contacto del pasajero. No adjuntar archivos al correo (va el botón al enlace).
  - No cambiar la leyenda sin la respuesta del contador para Venezuela (Progreso 67). No llamarlo «factura».
  - Las cifras de ganancia y de regalo van en verde; el rojo es solo para gastos y deudas.
- **Lo que sigue:** paso 3, impresora térmica Bluetooth en Driver con el interruptor «Tengo impresora» (espera la impresora de prueba, Progreso 68).

### Paso 2 · «Por WhatsApp» (26 dic 2026) — todos los países, apagado en todos; Estados Unidos cerrado

- **Qué es:** el pasajero que lo pide recibe el PDF de su recibo por WhatsApp, con la plantilla de utilidad `divoox_recibo_viaje` (español e inglés; el PDF va arriba y el botón abre el recibo). La plantilla está declarada en `apps/servidor/src/whatsappPlantillasAvisos.ts` y sin presentar en Meta: hasta que Meta la apruebe como utilidad, no se ofrece.
- **Las reglas** (`apps/servidor/src/recibo/reciboWhatsapp.ts` y `apps/servidor/src/rutas/reciboViaje.ts`):
  - Sale solo si el pasajero lo pidió: en la pregunta, en «Mis viajes» o con la elección recordada.
  - Nace apagado. Se enciende país por país, con su tope de mensajes al día, en Configuración del superadmin («Recibo de viaje por WhatsApp»; `config`, clave `recibo_whatsapp`, igual en todas las bases por estado). Unos ajustes ilegibles cuentan como apagado.
  - Donde el perfil del país lleva `reciboPorCorreoSiempre` (Estados Unidos) no se puede encender y, aunque se escriba en la base, no se ofrece.
  - El destino es el celular confirmado de la propia cuenta, nunca uno que mande la app. Con la baja pedida, o con otro número a medio confirmar, no se ofrece. El prefijo tiene que estar en `WHATSAPP_PREFIJOS` (de fábrica, +1 y +58): para encender otro país hay que sumarlo ahí.
  - El tope cuenta los recibos del día (UTC, como los demás topes) en los viajes de ese país. Al llegar, la app ofrece solo el correo, sin error.
  - Un mensaje por viaje: la fila de `recibos_envios` se aparta antes de llamar a Meta. Si Meta contesta que no, o avisa después que no lo entregó, queda «fallido»: no gasta el tope y se puede volver a pedir. Si Meta no contesta, queda «sin_respuesta»: pudo haber salido, así que cuenta y no se repite.
  - Un fallo nunca rompe la pantalla ni el cierre del viaje: la app ofrece el correo. Si la elección recordada era WhatsApp y ese viaje no salió, vuelve a preguntar.
  - Cada intento queda en `rezagados_mensajes` (canal `whatsapp_aviso`): de ahí salen el tablero, los gastos y el estado de entrega.
- **Cómo comprobar (vistas en ROJO):** `npx vitest run apps/servidor/src/rutas/reciboWhatsapp.test.ts apps/cliente/src/viajes/reciboWhatsapp.test.ts apps/panel/src/panel/WhatsappRecibo.test.tsx --coverage.enabled=false`.
- **Cómo se enciende:** presentar la plantilla en Meta (`node scripts/whatsapp/enviar-avisos-a-meta.mjs --solo divoox_recibo_viaje --enviar`), esperar que las dos queden aprobadas como utilidad y marcar el país en Configuración con su tope.
- **Qué NO tocar:**
  - No mandarlo sin que lo pidan, ni aceptar un número en la petición, ni dárselo al conductor.
  - No encenderlo de fábrica en ningún país ni quitar el tope.
  - No borrar la marca de un envío «sin_respuesta» para reintentar: podría llegar dos veces.
  - No cambiar el nombre ni las variables de la plantilla: si cambia el texto, se crea otra con `_v2`. No poner palabras de promoción ni «factura».
