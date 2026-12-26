# Autorización para tocar la billetera: recibo de cada carga, motivos «Abono» y «Fiado», y la deuda del fiado

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-saldo-recibo-fiado)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de billetera» — escrito por Richard en el chat de control de Gerencia el 26 de diciembre de 2026, hacia las 03:56 UTC, y pasado a esta sesión por Gerencia. Antes, ese mismo día, había respondido «Acepto» a la pregunta de Gerencia «¿Autorizas romper el congelamiento de billetera, para construir el recibo, el abono y el fiado del saldo de conductores?». Sobre «Abono» aclaró después que es saldo que Divoox le pone a alguien que no tiene (su ejemplo: un dólar para que una cuenta nueva no quede parada), sin deuda. Su pedido original (25 dic): «cuando uno le recarga al usuario, uno no ve el ticket o la factura… que se genere un ticket cada vez, para yo poderle mandar el ticket por WhatsApp y llevar un control de que él sepa cuánto debe… ponerle una parte que diga fiado… cuando él lo pague, uno adjunta el pago y ya a él no le va a salir deuda»
Commit:

## Qué se cambia

Aplica a todos los países. Caso C-6 de Gerencia, pantalla «Saldo de conductores» del panel de operaciones.

- `apps/servidor/src/saldoConductores.ts`: la carga manual acepta un motivo de lista fija (`clase`): regalo de arranque, pago móvil, corrección, «Abono» y «Fiado». El dinero se mueve igual que hoy: la misma fila en `cargas_saldo_conductor`, el mismo asiento en el libro, el mismo tope por carga y la misma doble firma. Con «Fiado», en el mismo lote nace la deuda en la tabla nueva `fiados_conductor`, y la carga entra solo si la deuda no pasa el tope. Toda carga manual deja en ese lote su recibo en la tabla nueva `recibos_saldo`, con número corto. Una clave por pedido hace que el doble toque sea una sola carga.
- `apps/servidor/src/rutas/saldoConductores.ts` y `apps/servidor/src/finanzas/controlDual.ts`: pasan el motivo, la nota y la clave. La lista de la ciudad trae además el celular, la placa y lo que cada persona debe.
- Archivos nuevos: `saldoFiadoSql.ts` y `saldoFiado.ts` (deuda, pagos, anulaciones, paso a fiado, historial), `rutas/saldoFiado.ts` (rutas del equipo y el recibo público), `reciboSaldoPdf.ts` (PDF vertical con el logo) y `packages/compartido/src/motivosCarga.ts` (los nombres de los motivos, en un solo lugar).
- Tablas nuevas, sin cambiar ninguna columna de las que existen: `fiados_conductor`, `pagos_fiado` y `recibos_saldo`. Están clasificadas en `borradoEsquema.ts` y contadas en `dineroDeLaCuenta.ts`.
- El pago de un fiado no mueve saldo ni ganancias. Solo baja la deuda, nunca por debajo de cero, con captura obligatoria y privada, y deja su propio recibo.
- Una deuda o un pago mal anotados se anulan con motivo y autor; la fila se conserva. Una carga manual vieja se puede pasar a fiado una sola vez (para la carga del 25 de diciembre a un Fleet Partner).
- No se toca el libro, los retiros ni la regla de lo que se puede retirar. El fiado vive en el saldo prepago, que ya hoy no se retira, y nunca se cobra solo.

### Cómo queda cada condición del tesorero

1. «Abono» carga saldo sin deuda; pagar un fiado es otro botón y no mueve saldo. Si la persona debe, la pantalla lo avisa antes de cargar un «Abono».
2. El fiado se decide solo por el motivo de la lista fija. Un texto que diga «fiado» no crea deuda. El regalo de arranque nunca es fiado.
3. Tope de deuda abierta: 50 USD por persona (en soles, 200), comprobado dentro de la misma orden que guarda la carga. No se convierten monedas.
4. Carga, asiento, deuda y recibo van en un solo lote. El pago entra solo si la deuda de ese momento lo cubre, con clave contra repetidos.
5. Pasar a fiado: solo cargas de tipo manual, una vez, con autor y motivo, y sin pasar el tope.
6. Solo el equipo con permiso de dinero registra y ve. El Gerente de Zona no ve ni registra nada de esto. Captura obligatoria y privada; aviso si la referencia ya se usó. Cada fiado, pago o anulación avisa a la persona.
7. Anular con motivo y autor, conservando la fila.
8. Sin cobro automático. `retirable.ts` no se tocó.
9. Recibo público: solo nombre de pila, monto, motivo fijo, fecha, número y si sigue vigente. Llave de 256 bits al azar, no se busca por número, sin indexar.
10. Cómo ve el conductor su deuda: en cada fiado, pago o anulación le llega un aviso a Driver que queda guardado en su campana y dice cuánto debe en ese momento, y el equipo le manda el recibo por WhatsApp. Una tarjeta fija dentro de Driver es un cambio de la app (módulo `app-driver`) y queda anotada para después de la 1.0. `dineroDeLaCuenta.ts` cuenta las tres tablas.

## Por qué

El 25 de diciembre Richard le cargó diez dólares a un Fleet Partner que compra etiquetas. No salió ningún comprobante para mandarle. Solo había tres motivos y tuvo que elegir «Corrección del equipo» para algo que era un fiado. Hoy nadie puede saber desde el panel cuánto debe esa persona ni marcar que pagó.

## Riesgo y consecuencias

El camino del dinero de la carga no cambia, pero el archivo que la ejecuta sí se edita. Si el lote nuevo fallara, una carga manual podría no guardarse; lo cubren las pruebas de la carga que ya existen y las nuevas. Un fiado mal anotado dejaría una deuda falsa a un conductor: se ve en rojo en su ficha y se corrige anulándola con motivo y autor, sin inventar un pago. Un pago registrado de más no puede pasar de la deuda. El recibo público podría revelar datos si alguien adivina su enlace: por eso el enlace lleva una llave larga al azar y no muestra apellido, celular ni saldo. Toca a los conductores a los que el equipo les cargue saldo a mano, hoy unas pocas cargas al día, con tope de cincuenta dólares por carga.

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
