# Autorización para tocar la billetera: un cobro en revisión no cuenta para premios ni alarmas

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-revision-no-cuenta-26dic)
Ordenó: Gerencia (la orden llegó por la sesión que encargó el trabajo; se confirma con la firma)
Cita: «Al rechazar el cobro, la carrera invitada vuelve a estar disponible (mira fundador.ts y sus estados); al aprobar, queda usada»
Commit: 99b645b5a7ffd612138d3d465a4d70a0b0ae80c9, c894342455b01043f92d2801d42f4acde693774a

## Qué se cambia

Todos los países, solo servidor. Dos archivos que son dependencia de la billetera; ninguno del módulo mismo:

- `apps/servidor/src/regalosDivoox.ts`: `saludRegalos` no cuenta como olvidado el regalo que espera con el cobro de su viaje, y `medirViajeReal` sigue la decisión del equipo cuando la hay.
- `apps/servidor/src/fundador.ts`: al rechazar el cobro, la carrera invitada vuelve al cliente y deja de darle puntos al conductor; al aprobarlo, el conductor recibe los puntos que esperaban.

El resto (metas, referidos, puntos por esperar, hitos, corte de flota y clientes de un conductor) está fuera del módulo.

## Por qué

Un barrido del tesorero (26 dic) halló que un viaje con el cobro pendiente o rechazado seguía contando para premios, que al aprobarlo nada volvía a contarlo y que a los 7 días ponía la salud en rojo y frenaba la publicación.

## Riesgo y consecuencias

- Si el filtro fallara, un conductor o un cliente dejaría de recibir un premio por un viaje normal. Solo afecta a viajes con fila en `cobros_viaje_revision`; los demás siguen igual.
- Al aprobar se pueden entregar premios de viajes de días anteriores: es lo que se busca, una sola vez cada uno.
- Un premio ya entregado no se quita al rechazar: Divoox asume ese monto.

## Cómo se vuelve atrás

Se revierten los commits de esta rama y se publica por el tren. No hay columnas ni tablas nuevas.

## Respuesta del dueño

<!-- La escribe el tesorero (o el revisor de calidad), nunca el autor. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
