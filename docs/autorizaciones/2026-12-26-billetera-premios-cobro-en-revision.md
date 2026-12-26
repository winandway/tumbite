# Autorización para tocar la billetera: un cobro en revisión no cuenta para premios ni alarmas

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-revision-no-cuenta-26dic)
Ordenó: Gerencia (corrección de un hueco del inicio de viaje sin código, C-INICIO-IMPOSIBLE-DE-OLVIDAR, que Gerencia ordenó el 26 dic por encargo de Richard; el hueco lo halló el tesorero ese mismo día; se confirma con la firma)
Cita: sin cita textual propia: no es un pedido nuevo sino el cierre de un fallo de lo ya ordenado; la frase que estaba aquí era del encargo interno al desarrollador, no de Gerencia ni de Richard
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

Contesta: tesorero

Qué gana: Un viaje con el cobro pendiente o rechazado deja de contar para metas, referidos, regalo por viajes, promo de carreras, puntos por esperar, hitos, corte de flota y clientes traídos. Al aprobarlo se cuenta lo que se puede recuperar. Al rechazarlo, la carrera invitada vuelve al cliente y se quitan sus puntos. El regalo que espera con su cobro ya no pone la salud en rojo a los siete días.

Qué puede romper: No hallé doble pago. Aprobar o rechazar dos veces responde 409, aprobar tras un rechazo cortado también, y cada premio tiene su llave única. No hay gasto nuevo sin tope. Quedan estos límites, ninguno bloquea.

1. Rama siguiente, deja sin pagar dinero real. La meta que cerró hace más de una hora pierde el bono al aprobar tarde. También puede perderlo si otros agotan el presupuesto o el cupo mientras espera.
2. Rama siguiente, deja sin pagar dinero real. Si el servidor cae justo después de aprobar, solo referidos y metas (dentro de su plazo) tienen reintento por reloj. Fidelidad, promo, puntos del fundador y cliente traído se pierden, y no se puede volver a aprobar.
3. Aceptable, cuesta dinero real a Divoox. Un premio ya entregado no se quita al rechazar, ni el Bronce del fundador con sus días sin comisión.
4. Rama siguiente, caso estrecho. Si el aviso tardío cae después del corte de flota y luego se aprueba, la comisión entra en dos semanas. Divoox puede pagar dos veces el 3 % del socio por ese viaje. El cobro al conductor sigue topado por su deuda.
5. Rama siguiente. Con aviso tardío y rechazo, los puntos por esperar ya dados no se quitan.
6. Rama siguiente, ya pasaba antes. Un conductor de flota con saldo a favor parcial puede quedar debiendo en el corte la comisión retenida. Si luego se rechaza, le vuelve como saldo.
7. Aceptable, no saca dinero. El regalo de bienvenida sigue contando el viaje rechazado como usado.
8. Aceptable. saludSaldoClientes no tiene el mismo fallo: una revisión de más de siete días sale como «espera», no como error, y no da 503.

¿Puede esperar a la 1.0?: no

Veredicto: CUADRA (leído sobre ab89481f426, sin correr pruebas; la nube en verde, corrida 51993452672).
