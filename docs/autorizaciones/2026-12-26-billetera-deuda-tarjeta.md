# Autorización para tocar el dinero del conductor: con tarjeta, la deuda anterior del pasajero no se le descuenta (C-DEUDA-TARJETA-NO-DESCUENTA)

Módulo: billetera
Tipo: normal
Autor: desarrollador (sesión del recibo y el fiado, rama fase-deuda-anterior-tarjeta-26dic)
Ordenó: Gerencia
Cita: «En el papel va como arreglo preventivo, tipo normal, con la verdad: el fallo está vivo en el código y saltaría el primer día que se cobre un viaje con tarjeta, en Estados Unidos; hoy no le ha costado nada a nadie.» (sesión de control de Gerencia, 26 dic 2026)
Commit: (los de la rama fase-deuda-anterior-tarjeta-26dic que tocan `apps/servidor/src/rutas/viajes.ts`)

## Qué se cambia

Aplica a todos los países. En `apps/servidor/src/rutas/viajes.ts`, el cierre del viaje (`cerrarCuentaViaje`) ya no suma la cancelación anterior del pasajero cuando el viaje se paga con tarjeta. Con tarjeta la deuda no se marca cobrada, no entra al total del viaje, no se le descuenta al conductor y Divoox no la anota como recuperada. Sigue pendiente y se cobra del Saldo Divoox del pasajero o en su próximo viaje pagado en mano. En Estados Unidos no hay Saldo Divoox: allá solo queda el pago en mano.

En efectivo, pago móvil, Saldo Divoox y regalo no cambia nada: ahí el conductor recibe en mano lo que falta del total.

En la carrera invitada del Conductor Fundador, la invitación cubre solo la carrera. Antes cubría también la deuda anterior, y el conductor la ponía dos veces: al invitarla y al descontársela. Ahora la deuda la paga el pasajero en mano.

No se toca la autorización de la tarjeta, la captura ni ningún saldo. No se crea ningún cobro nuevo. El archivo no está en la lista del módulo congelado; el papel se escribe igual porque es dinero de conductores.

## Por qué

Es un arreglo preventivo. Lo halló el tesorero al revisar otra rama. Con tarjeta se captura solo lo autorizado, que es el precio cotizado exacto, pero el cierre sumaba igual la deuda anterior, la marcaba cobrada y se la descontaba al conductor. El conductor la habría puesto de su bolsillo.

Medido en producción el 26 dic 2026, solo con lecturas: no hay ni un viaje con tarjeta, en ningún país, y la tabla de cobros de viaje con tarjeta está vacía. Por tarjeta no le ha costado nada a nadie. Tampoco hubo ninguna carrera invitada. Las deudas cobradas dentro de un viaje fueron todas en efectivo o pago móvil, en Venezuela; el tesorero pidió revisar aparte las de pago móvil, que no dependen de este cambio. El fallo saltaría el primer día que se cobre un viaje con tarjeta, en Estados Unidos.

## Riesgo y consecuencias

Si sale mal, una deuda podría quedarse sin cobrar en un viaje donde sí correspondía cobrarla. Las deudas pendientes de hoy son pocas y todas de Venezuela. El conductor afectado ya recibió su parte al cancelarse el viaje, así que ningún conductor pierde. Lo que queda en juego es que Divoox tarde más en recuperar esas deudas de quien pague siempre con tarjeta.

La app del pasajero todavía avisa «Se suma un cargo pendiente de un viaje anterior» antes de elegir cómo paga. Con tarjeta ya no se suma. Está anotado en la fila.

Carro con tarjeta en Estados Unidos no debe abrirse sin este arreglo en main.

## Cómo se vuelve atrás

Se revierten los commits de la rama y se publica por el tren. No hay tablas ni datos que deshacer. Unos minutos, más la publicación.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Con tarjeta, la deuda anterior del pasajero deja de descontársele a un conductor que no la recibió, y Divoox deja de anotar como recuperado un dinero que no entró. En la carrera invitada, el conductor deja de poner la deuda dos veces.
Qué puede romper: Quien paga siempre con tarjeta y no tiene saldo nunca salda la deuda, y Divoox ya se la acreditó al conductor afectado. Es poco dinero y ningún conductor pierde.
¿Puede esperar a la 1.0?: No, porque saltaría con el primer viaje con tarjeta en Estados Unidos y es dinero de conductores.
Decisión del tesorero: CUADRA (26 dic), en dos miradas: el arreglo de tarjeta sobre e0f5a3ff013 y la carrera invitada sobre b1a126d65df. Corrió las pruebas de tarjeta y de la carrera invitada, todas en verde, y las lecturas de producción; lo demás lo leyó. Su respuesta la transcribió el autor porque el tesorero solo mira y no escribe archivos.

Revisor de calidad: APROBADO sobre b1a126d65df, en segunda pasada. Vio fallar las dos pruebas nuevas sin el arreglo.

Riesgos que deja anotados y no frenan:

- No está probado que en pago móvil el conductor reciba la deuda que se le descuenta. Pidió que Gerencia revise cinco viajes antes de decir que no hay nada que devolver.
- Con Saldo Divoox la cuenta cuadra, pero el conductor no puede confirmar ni reportar la deuda que cobra en mano.
- El cargo de una deuda al saldo no comprueba que la deuda siga pendiente; si un viaje la cobra en mano justo en medio, el pasajero pagaría dos veces. No hay casos.
- Con tarjeta, la espera de más entra al total pero no se captura.
