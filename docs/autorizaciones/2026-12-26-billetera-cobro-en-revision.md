# Autorización para tocar la billetera: el cobro de un viaje iniciado lejos espera al equipo

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-inicio-sin-codigo-26dic)
Ordenó: Gerencia
Cita: «el cobro de ese viaje queda EN REVISIÓN por el camino que ya existe […]: no se le acredita al conductor ni se captura tarjeta o saldo adelantado hasta que el equipo lo resuelva»
Commit: 81cdfc7697c96f01483dade73242b84a37268092, 944cd7d2e3e19c1b0fdac7146113ef381cfa55e7, eafc6c2d291ed3e61c2e05af94cd0ad1311519a6, 0736583141cc61ee02d3cce9de293f4554b39d88, 5d9b4710ae5d5c58d526c18bc99961a040a59602

## Qué se cambia

Aplica a todos los países. El cobro de un viaje espera la decisión del equipo solo en tres casos:

1. El pasajero, o quien pidió para otra persona, avisa que no va en el vehículo, durante el viaje o hasta 30 minutos después.
2. El viaje empezó a más de 300 metros de la recogida y duró o recorrió menos del 20 % de lo estimado.
3. Empezó sin una ubicación reciente y fue muy corto.

Si el pasajero solo no contesta «¿Ya vas en el viaje?» y el viaje fue normal, se cobra como siempre. Es decisión de Gerencia, por el estándar del mercado: se cobra y se puede reclamar.

Mientras espera no se captura la tarjeta, no se acredita Saldo Divoox ni regalo al conductor y la comisión sigue apartada. Una persona del equipo con permiso de conciliar decide UNA vez, con auditoría, y todo se mueve junto:

- Aprobar: se captura la tarjeta, el conductor recibe el Saldo Divoox y el regalo, y se cobra la comisión.
- Rechazar: la tarjeta se suelta o se devuelve, el saldo vuelve al pasajero a sus mismos lotes, el regalo vuelve al presupuesto y la comisión vuelve al conductor. Lo que él ya había recibido sale de sus ganancias, con el asiento contrario en el libro.
- Efectivo o pago directo al conductor: Divoox no lo mueve; solo se decide la comisión.

Correcciones pedidas por el tesorero (26 dic):

- El viaje sigue pendiente hasta que todo el dinero se movió. Un rechazo empezado ya no se puede aprobar, solo terminar; al retomarlo se comprueba en Stripe si la tarjeta ya se devolvió, para no repetirlo ni quedar trabado. Mientras alguien decide, otra persona no puede; si el proceso se cayó, se libera a los 5 minutos. Una aprobación cortada se puede terminar o rechazar.
- Al rechazar, la deuda anterior del pasajero que se sumó a ese viaje vuelve a pendiente, el conductor recupera el descuento y Divoox deshace su asiento `cancelacion_recuperada`. Vale en todas las formas de pago, también en efectivo: rechazar es decir que ese pasajero no iba, así que no se la pagó a nadie.
- La comisión devuelta sale del historial de dinero y anula los puntos que dio. En la parte del Gerente ya se restaba sola.

Las pantallas de saldo de clientes y de regalos no muestran ni resuelven un viaje que espera aquí. No se crea ningún cobro nuevo.

Archivos del módulo o de sus dependencias: `apps/servidor/src/finanzas/conductor.ts` (devolver la comisión), `apps/servidor/src/cancelacionCredito.ts` (deshacer el cobro de una deuda), `apps/servidor/src/viajesCobro.ts` (solo la aprobación cobra lo retenido), `apps/servidor/src/historialDinero.ts`, `apps/servidor/src/puntos.ts`, `apps/servidor/src/saldoCliente.ts` (revertir un saldo ya cobrado y seguir la decisión del cobro), `apps/servidor/src/regalosDivoox.ts` (lo mismo con el regalo, y la medición del viaje), `apps/servidor/src/rutas/saldoClientes.ts`, `apps/servidor/src/rutas/regalosDivoox.ts`, `apps/servidor/src/rutas/dinero.ts` (nombre del movimiento) y la tarjeta del panel. Las piezas nuevas son `apps/servidor/src/cobroEnRevision.ts` y `apps/servidor/src/cobroRetenido.ts`, con su tabla `cobros_viaje_revision`. Las alertas de olvidar iniciar entran como avisos en la lista única de señales: no apagan el crédito.

## Por qué

El revisor de calidad reprodujo un cobro completo sin pasajero: «Llegué» en la recogida, iniciar a 6,9 km y terminar enseguida cobraba el precio acordado. Después encontró que, con Saldo Divoox, la revisión quedaba partida en dos pantallas: se podía cobrar la comisión sin pagar al conductor, o pagarle y además devolverle la comisión, y un aviso tardío no le devolvía el saldo al pasajero.

## Riesgo y consecuencias

- Un viaje largo iniciado lejos se cobra aunque el pasajero no conteste. Si de verdad no iba, tiene que avisarlo o reclamar.
- Al rechazar un viaje cuyo dinero ya se había acreditado, las ganancias del conductor pueden quedar en negativo si ya lo retiró o lo pasó a su saldo; se compensan con lo siguiente que Divoox le abone.
- La autorización de una tarjeta dura unos siete días. La campana y el menú avisan, y el panel muestra los días que quedan. Si vence, ese cobro se pierde: aprobar da error y dice que se rechace o se abra un caso.
- Si algo falla a mitad de una decisión, el viaje sigue pendiente y se repite sin mover dinero dos veces. Un rechazo a medias solo se puede terminar.
- Si el conductor sí hubiera cobrado en mano una deuda anterior en un viaje que se rechaza, se la queda y el pasajero la vuelve a deber: el equipo lo ve en la tarjeta antes de rechazar.
- Lo que gana un conductor por un cliente que él invitó (`clientesConductor.ts`) no se devuelve si el aviso llega después de terminar. Queda anotado aparte.
- Los viajes iniciados cerca de la recogida se cobran como siempre.

## Cómo se vuelve atrás

Antes de revertir se resuelven en el panel los cobros pendientes, porque el código viejo no los conoce. Después se revierten los commits nombrados arriba y se publica por el tren. La tabla nueva puede quedarse.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Se cierra el cobro completo de un viaje sin pasajero. Tarjeta, Saldo Divoox, regalo, comisión y deuda anterior se deciden juntos, y el dinero cuadra al aprobar, al rechazar y al retomar una decisión cortada.
Qué puede romper: Un rechazo tardío puede dejar las ganancias del conductor en negativo si ya retiró el dinero; si no vuelve, Divoox pierde ese monto. En efectivo, si el conductor sí cobró en mano una deuda anterior, se la queda y el pasajero la vuelve a deber.
¿Puede esperar a la 1.0?: No, porque sin esta revisión, al quitar el código queda abierto el cobro de un viaje sin pasajero.
Decisión del tesorero: CUADRA (segunda pasada, 26 dic, sobre d632276b7e7). Los dos fallos de la primera pasada quedaron corregidos en 5d9b4710ae5. La firma de riesgo alto es de Gerencia o de Richard.

Comprobado con pruebas temporales: rechazo cortado (aprobar da 409 y repetir el rechazo lo termina), deuda anterior con tarjeta y en efectivo (vuelve a pendiente y el conductor queda en cero), devolución hecha en Stripe sin anotar (no se repite), aprobación cortada después de capturar (el rechazo devuelve una sola vez), dos rechazos a la vez (uno recibe 409) y bloqueo vencido. Las pruebas de dinero relacionadas pasan: 414 de 414.

Criterio del efectivo: lo acepto. Rechazar es decir que el pasajero no iba. Antes de rechazar un viaje con deuda anterior, el equipo debe preguntarle al pasajero si pagó; si pagó, se anula la deuda después y Divoox asume ese monto.

Riesgos que quedan y no frenan la firma:

- El bloqueo de 5 minutos no identifica a su dueño. Para mover dinero dos veces haría falta que una petición siguiera viva más de 5 minutos mientras otra persona toma la decisión contraria. No lo veo probable en el servidor actual.
- La ganancia por cliente invitado no se deshace al rechazar. No frena esta rama: el programa nace apagado (no comprobé su estado en producción). Hay que corregirlo antes de encenderlo.
- La deuda anterior con tarjeta ya estaba en main: se captura solo el precio cotizado, pero la deuda se marca cobrada y se le descuenta al conductor. No frena esta rama, que no lo empeora. Es dinero de conductores y debe ir arriba en la fila.
