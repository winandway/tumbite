# Autorización para tocar la billetera: recibo de cada carga, motivos «Abono» y «Fiado», y la deuda del fiado

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-saldo-recibo-fiado)
Ordenó: Richard
Cita: «cuando uno le recarga al usuario, uno no ve el ticket o la factura… que se genere un ticket cada vez, para yo poderle mandar el ticket por WhatsApp y llevar un control de que él sepa cuánto debe… ponerle una parte que diga fiado… cuando él lo pague, uno adjunta el pago y ya a él no le va a salir deuda»
Commit:

## Qué se cambia

Aplica a todos los países. Caso C-6 de Gerencia, pantalla «Saldo de conductores» del panel de operaciones.

- `apps/servidor/src/saldoConductores.ts`: la carga manual reconoce dos motivos nuevos, «Abono» y «Fiado». El dinero se mueve igual que hoy: la misma fila en `cargas_saldo_conductor`, el mismo asiento en el libro, el mismo tope por carga y la misma doble firma. Cuando el motivo es «Fiado», en el mismo lote nace una fila en la tabla nueva `fiados_conductor`. Toda carga manual deja además una fila en la tabla nueva `recibos_saldo`, con su número corto.
- `apps/servidor/src/rutas/saldoConductores.ts`: rutas nuevas para leer el recibo, ver la deuda por persona, registrar el pago de un fiado con su captura obligatoria y pasar a fiado una carga manual ya hecha (para la carga del 25 de diciembre a un Fleet Partner).
- Archivos nuevos del servidor para el fiado y el recibo, y la página pública del recibo, que solo muestra el nombre de pila, el monto, el motivo, la fecha y el número.
- Tablas nuevas, sin cambiar ninguna columna de las que existen: `fiados_conductor`, `pagos_fiado` y `recibos_saldo`.
- El pago de un fiado no mueve saldo ni ganancias. Solo baja la deuda, nunca por debajo de cero, y deja su propio recibo.
- No se toca el control dual, el libro, los retiros ni la regla de lo que se puede retirar. El fiado vive en el saldo prepago, que ya hoy no se retira.

## Por qué

El 25 de diciembre Richard le cargó diez dólares a un Fleet Partner que compra etiquetas. No salió ningún comprobante para mandarle. Solo había tres motivos y tuvo que elegir «Corrección del equipo» para algo que era un fiado. Hoy nadie puede saber desde el panel cuánto debe esa persona ni marcar que pagó.

## Riesgo y consecuencias

El camino del dinero de la carga no cambia, pero el archivo que la ejecuta sí se edita. Si el lote nuevo fallara, una carga manual podría no guardarse; lo cubren las pruebas de la carga que ya existen y las nuevas. Un fiado mal anotado dejaría una deuda falsa a un conductor: se ve en rojo en su ficha y se corrige con un pago registrado, que queda con autor. Un pago registrado de más no puede pasar de la deuda. El recibo público podría revelar datos si alguien adivina su enlace: por eso el enlace lleva una llave larga al azar y no muestra apellido, celular ni saldo. Toca a los conductores a los que el equipo les cargue saldo a mano, hoy unas pocas cargas al día, con tope de cincuenta dólares por carga.

## Cómo se vuelve atrás

Se revierten los commits de esta rama y se publica por el tren. Las tablas nuevas pueden quedarse: nada más las lee. Las cargas hechas como «Abono» o «Fiado» siguen siendo cargas manuales válidas con su motivo escrito. Las deudas anotadas dejarían de verse en el panel hasta volver a publicar.

## Respuesta del dueño

<!-- Transcrita tal cual de la respuesta del tesorero (su puesto solo lee), 25 dic 2026, antes de programar. -->

Contesta: tesorero
Qué gana: cada carga manual deja un comprobante para mandar por WhatsApp, y el equipo sabe quién debe, cuánto y si ya pagó, sin usar «Corrección del equipo» para un fiado.
Qué puede romper: un fallo en el lote puede dejar sin guardar toda carga manual; «Abono» se puede confundir con el pago de un fiado y regalar saldo sin bajar la deuda; una sola persona puede fiar o dar por pagada una deuda sin segunda firma; y el recibo público puede exponer datos.
¿Puede esperar a la 1.0?: sí, porque no hay nada roto ni dinero trabado, hubo una sola carga manual en los últimos siete días (10 USD) y esa deuda se puede anotar a mano en Gerencia.
Decisión del tesorero: no se programa todavía la parte de billetera. Richard dijo «va de último, pero se hace», pero la carta solo levanta el «puede esperar» con la frase exacta «autorizo romper el congelamiento de billetera». Si la escribe, el riesgo es alto, firma Gerencia o Richard, y se exige esto:

1. Abono y pago separados. «Abono» es dinero ya recibido que entra como saldo. Pagar un fiado es otro botón y no mueve saldo. Si la persona tiene deuda abierta, la pantalla lo avisa antes de cargar un «Abono».
2. Fiado explícito. Se decide por un campo o una lista fija en los dos idiomas, nunca por texto libre. Nunca sobre un regalo de arranque.
3. Tope en código. La deuda abierta por persona no pasa de 50 USD y se comprueba en la misma sentencia. En otra moneda, el equivalente definido en código. Subirlo es orden de Richard. No se convierten monedas.
4. Atomicidad. Carga, asiento, recibo y fiado van en un solo lote. El pago solo entra si la suma no pasa la deuda, también con dos toques a la vez, y lleva clave contra repetidos. Cada prueba se ve en rojo.
5. Pasar a fiado una carga vieja. Solo cargas de tipo manual, una vez por carga, con autor y motivo.
6. Quién registra. Solo el equipo con permiso de dinero, nunca el conductor ni el Gerente de Zona. Con comprobante obligatorio y privado, y aviso si la referencia ya se usó. Cada fiado, pago o anulación avisa a la persona.
7. Corregir sin inventar pagos. Una deuda mal anotada se anula con motivo y autor, y el registro se conserva. No se tapa con un pago falso.
8. Sin cobro automático. La deuda no se descuenta sola del saldo ni de las ganancias. `retirable.ts` no se toca.
9. Recibo público. Solo nombre de pila, monto, motivo de la lista fija, fecha y número. Nunca apellido, celular, placa, ciudad, saldo, deuda total, autor, comprobante ni texto libre. Enlace con llave al azar de al menos 128 bits, sin buscar por número y sin indexar.
10. Completar el papel. C-6 pide que el conductor vea cuánto debe y el papel no lo incluye. Hay que decir cómo lo ve. También revisar que `dineroDeLaCuenta.ts` cuente las deudas.
