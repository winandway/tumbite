# Autorización para tocar la billetera: Camiones aparta la comisión al aceptar el acuerdo

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-camiones-clasificados)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de billetera para que Camiones aparte la comisión al aceptar el acuerdo, igual que los viajes» (26 dic 2026, 22:52 UTC)
Commit: 0af334f1073, f64ca61fdc3, fb953863c69, 957cf45f7ad, 0e4facaaf77

## Qué se cambia

Aplica a Venezuela, solo a Camiones. Un único archivo del módulo: `apps/servidor/src/finanzas/conductor.ts`. Se agrega `PREFIJO_FLETE` y la referencia de una reserva cuya operación empieza por él es `reserva_camion:` en vez de `reserva_viaje:`. Las funciones que apartan, cobran y devuelven son las de los viajes. `devolverReservaViaje` gana una condición que solo se agrega para un flete: no devuelve lo apartado si el acuerdo sigue contratado y con comisión (lo pidió el tesorero en su primera pasada). Para un viaje, la referencia y las sentencias quedan iguales.

Fuera del módulo, en `apps/servidor/src/camiones/`: al aceptar el cliente se aparta la comisión; al entregar se cobra; al cancelar antes de recoger, o si el equipo resuelve no cobrar, vuelve al conductor. Quien no tiene con qué no firma y se le dice cuánto le falta. La pasada del reloj termina lo que quedó a medias. Se quitan la comisión pendiente y su reintento. La actividad del saldo (`apps/servidor/src/rutas/internacional.ts`) muestra la reserva de un flete igual que la de un viaje.

No se toca nada más de la billetera: ni retiros, ni recargas, ni crédito, ni el libro.

## Por qué

La comisión solo se comprobaba. El conductor podía gastar ese saldo antes de entregar, y dos clientes que aceptaban a la vez podían contratarlo con saldo para una sola comisión.

## Riesgo y consecuencias

- El saldo disponible del conductor baja al aceptar, no al entregar, como en los viajes.
- Al cobrar se usa el mismo camino de los viajes: la comisión entra en la parte del Gerente de Zona y suma puntos al conductor. Lo decidió Richard con botón (26 dic 2026, entre 23:28 y 23:51 UTC). Pregunta: «En Camiones, cuando se cobra la comisión de un flete, ¿el Gerente de Zona recibe su parte y el conductor suma puntos, igual que en los viajes?». Respuesta: «Sí, igual». Medido en `apps/servidor/src/camiones/dineroPuntaAPunta.test.ts`, también con un conductor de flota (su 15 % entra en el corte de la semana).
- En el rastro de la parte del Gerente y en el de los puntos, el flete queda atado a su renglón del libro (que lleva el acuerdo en la referencia); la columna de la operación queda vacía porque un flete no es una operación de viaje.
- Un flete recogido y sin marcar la entrega deja la comisión apartada hasta que el equipo decida.
- Si la base falla entre escribir el estado y mover el dinero, la pasada lo termina en unos diez minutos. Si el flete se entregó hace más de un día, el cobro se reintenta una vez al día; mientras tanto sigue apartado.
- El historial de dinero del equipo (`apps/servidor/src/historialDinero.ts`, solo lectura; es del módulo «recargas», que está por estabilizar y no congelado) muestra cada flete en su propia línea, con su comisión apartada, cobrada o devuelta según el libro. En Driver, la actividad del saldo ya lo decía.
- En la semana de la flota, los fletes entregados se cuentan aparte de los viajes. La comisión de un flete cuenta para la semana, el corte y el 3 % del socio cuando se entrega, nunca al apartarse: un flete que se cancela después del corte no deja a nadie en pausa. «Generado» es solo de viajes: el precio del flete se paga entre ellos.
- Límite conocido: una persona con dos cuentas puede contratarse a sí misma y sumar puntos. Paga la comisión igual. El freno de los puntos compara cuentas, no personas, también en los viajes.
- Al aceptar, las ganancias del conductor pueden pasar a su saldo o usarse su crédito, como en los viajes; al cancelar vuelve al saldo.
- Camiones está apagado en producción: hoy no hay ningún flete real.

## Cómo se vuelve atrás

Se apaga Camiones en la ciudad y se resuelven los fletes en curso (entregar o cancelar), porque el código viejo no conoce la referencia nueva. Después se revierte el commit nombrado arriba y se publica por el tren.

## Respuesta del dueño

Contesta: tesorero
Qué gana: la comisión de cada flete queda apartada al aceptar y se cobra una sola vez al entregar. Un mismo saldo ya no sirve para dos fletes. El Gerente de Zona y los puntos reciben el flete igual que un viaje, el corte de la flota lo cuenta cuando se entrega y el historial de dinero muestra su comisión apartada, cobrada o devuelta.
Qué puede romper: el saldo disponible del conductor baja al aceptar; sus ganancias pueden pasar a saldo o usarse su crédito, y al cancelar vuelve al saldo, no a ganancias. Un flete recogido y sin entregar retiene la comisión hasta que el equipo decida. La pantalla de la semana de la flota muestra como deuda lo apartado de un flete sin entregar, aunque el corte no lo cobra. Un flete al que el equipo le quita la comisión no cuenta como venta en el historial, aunque se haya hecho. Los viajes no cambian.
¿Puede esperar a la 1.0?: sí, porque Camiones sigue apagado en producción y hoy no hay dinero en riesgo. Entra ahora porque Richard autorizó romper el congelamiento de billetera, y tiene que estar puesto antes de encender Camiones en cualquier ciudad.
Decisión del tesorero: CUADRA (cuarta pasada, 26 dic, sobre 0e4facaaf77). Apruebo el cambio en la billetera dentro de la cita, para Venezuela y solo Camiones. No autoriza encender Camiones en producción: eso lo decide Richard.

## Firma de Gerencia

Firmado el 26 dic 2026 sobre 81e8a8c0cdf. Cubre la reserva de la comisión de Camiones. No autoriza encender Camiones en ninguna ciudad. Si al unir con la rama principal cambia algo de `finanzas/`, la firma se pide otra vez.
