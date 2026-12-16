# Autorización: billetera · la comisión se aparta en cada vuelta (C-RESERVA-POR-VUELTA)

Módulo: billetera
Tipo: normal
Autor: sesión «plan de escala» (rama claude/fase-cero-comision)
Ordenó: Richard (por Gerencia, 16 dic 2026)
Riesgo: alto (dinero de conductores y de Divoox)
Cita: «Arranca los nueve cambios de la fase cero de tu respuesta a la V3, en el orden de tu sección 10.»
Autorizó: Richard, por escrito en el chat de Gerencia, el 16 dic 2026. Respondiendo a «falta tu sí a la fase cero», sus palabras exactas: «SI». Es el primero de los nueve cambios (F0-1).
Interruptor: ninguno, como dice el plan aprobado: es una corrección de dinero. La vuelta atrás es devolver el commit; el libro no se edita.
Países: todos · servidor

## Qué se cambia

En `finanzas/conductor.ts` y en su dependencia `internacional/libro.ts`, la reserva de la comisión del conductor lleva una referencia por vuelta: si el mismo viaje o pedido le vuelve a llegar, se aparta de nuevo, se cobra una sola vez al terminar y, si no se hace, vuelve entera. La devolución nunca toca la comisión de un viaje que sigue siendo de ese conductor. El reloj cobra lo apartado de un viaje que ese mismo conductor terminó, y la salud lo vigila.

## Por qué

Medición en producción del 16 dic, solo lectura: de los 55 viajes terminados en los últimos siete días, los 55 pagaron su comisión. No hay nada que cobrar ni devolver del pasado. El cambio prepara la billetera para un viaje o pedido que vuelve al mismo conductor, algo que crece con más gente usando la app.

## Riesgo y consecuencias

Si sale mal, a un conductor se le podría apartar la comisión dos veces por un rato (el reloj devuelve lo que sobra a la media hora) o un viaje podría terminar sin cobrar su comisión (la salud se pone en rojo ese mismo día). Toca el saldo prepago de los conductores donde rige la comisión por saldo: Venezuela, Ciudad Guayana y Colombia. Son centavos por viaje. Las primeras vueltas de cada viaje usan la misma referencia de antes.

## Cómo se vuelve atrás

Se revierte el commit del cambio y se publica por el tren. La primera vuelta de cada viaje tiene la referencia de siempre, así que el código anterior sigue leyendo bien lo apartado; lo de las vueltas siguientes lo devuelve la tarea del reloj de las reservas colgadas.
