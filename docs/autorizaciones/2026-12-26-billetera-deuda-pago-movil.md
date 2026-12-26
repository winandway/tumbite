# Autorización para tocar el dinero del conductor: con pago móvil, la deuda anterior del pasajero no se le descuenta (C-DEUDA-SOLO-SI-LA-RECIBE)

Módulo: billetera
Tipo: normal
Autor: desarrollador (sesión del recibo y el fiado, rama fase-deuda-anterior-pago-movil-26dic)
Ordenó: Gerencia
Cita: «Los cinco viajes de pago móvil no se quedan solo como seguimiento: es dinero de conductores en producción y sigue pudiendo pasar hoy en Venezuela. Arreglo de raíz […] si él confirmó un monto sin la deuda, o reportó que no le llegó el pago, la deuda NO se marca cobrada ni se le descuenta.» (sesión de control de Gerencia, 26 dic 2026)
Commit: (los de la rama fase-deuda-anterior-pago-movil-26dic que tocan `apps/servidor/src/rutas/viajes.ts`)

## Qué se cambia

Aplica a Venezuela y Perú, y a todo país con pago a celular (Pago Móvil, Yape, Plin). En `apps/servidor/src/rutas/viajes.ts`, el cierre del viaje ya no suma la cancelación anterior del pasajero cuando el viaje se paga a celular. La deuda no se marca cobrada, no entra al total, no se le descuenta al conductor y Divoox no la anota como recuperada. Sigue pendiente y se cobra del Saldo Divoox del pasajero o en su próximo viaje en efectivo.

Lo mismo en un viaje pagado entero con Saldo Divoox: ahí el conductor no cobra nada en la mano y no puede confirmar ni reportar un pago, así que la deuda tampoco se le suma. Lo pidió el tesorero.

En efectivo no cambia nada. La app del pasajero (`apps/cliente/src/viajes/textos.ts`) y la guía pública de cancelación dicen ahora que el cargo pendiente se suma si paga en efectivo.

No se toca ningún saldo ni se devuelve nada. La rama va encima de la de tarjeta (C-DEUDA-TARJETA-NO-DESCUENTA), porque cambia la misma regla.

## Por qué

El conductor confirma el pago móvil con el pasajero a bordo, por el precio del viaje. La deuda se sumaba después, al terminar, y se le descontaba aunque él hubiera confirmado un monto sin ella, hubiera reportado que el pago no le llegó o no hubiera confirmado nada.

Medido en producción el 26 dic 2026, solo con lecturas: cinco viajes por pago móvil en Venezuela, del 10 al 18 de diciembre, con cinco conductores. Se les descontaron 6,24 dólares en total. En uno, el conductor había reportado que no le llegó ni el precio del viaje. Sigue pudiendo pasar hoy.

## Riesgo y consecuencias

Divoox tarda más en recuperar las deudas de quien paga siempre por pago móvil, que es la forma de pago más usada en Venezuela. El conductor afectado por la cancelación ya recibió su parte, así que ningún conductor pierde. Las deudas pendientes de hoy son pocas.

No se construyó el cobro de la deuda dentro del monto del pago móvil. Es una función nueva y quedó en la fila.

La app del pasajero cambia un texto: necesita su compilación del día para que se vea. Hasta entonces, la app vieja sigue diciendo que el cargo se suma.

## Cómo se vuelve atrás

Se revierten los commits de la rama y se publica por el tren. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Por pago móvil, al conductor ya no se le descuenta una deuda que no confirmó haber recibido.
Qué puede romper: Divoox tarda más en recuperar deudas de quien no paga en efectivo. Hoy es muy poco lo pendiente de pasajeros que viajan y nunca pagan en efectivo.
¿Puede esperar a la 1.0?: No. Es dinero de conductores en producción y puede volver a pasar hoy.
Decisión del tesorero: CUADRA (26 dic). Aprobado en dos miradas: el pago móvil sobre 40037c0d11b y el cierre con Saldo Divoox sobre d1b65cb40dc. Corrió las pruebas del pago móvil, del pago dividido y del saldo, todas en verde, y las lecturas de producción; el cobro posterior de la deuda, el saldo parcial y el viaje para otra persona los comprobó leyendo el código. Devolver lo ya descontado es decisión de Richard. Su respuesta la transcribió el autor porque el tesorero solo mira y no escribe archivos.

Revisor de calidad: APROBADO sobre d1b65cb40dc, en tercera pasada. Vio fallar las pruebas nuevas sin el arreglo.
