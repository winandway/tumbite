# Autorización para tocar la billetera: un cobro en revisión no cuenta para premios ni alarmas

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-revision-no-cuenta-26dic)
Ordenó: Richard (26 dic 2026, 22:52 UTC, por escrito en la sesión de Gerencia)
Cita: «autorizo romper el congelamiento de billetera para que un viaje con el cobro en revisión no cuente para premios y se devuelva la carrera invitada si se rechaza»
Segunda cita: pregunta de Gerencia, con botón: «¿Autorizas que, al aprobar el equipo el cobro de un viaje en revisión, ese viaje cuente como real para los premios, incluidos los puntos del fundador, y que el regalo que espera con su cobro no dispare la alarma?». Respuesta de Richard: «Autorizo» (26 dic 2026, 22:55 UTC, en la sesión de Gerencia)
Commit: 99b645b5a7ffd612138d3d465a4d70a0b0ae80c9, c894342455b01043f92d2801d42f4acde693774a, 7eddeaf0724e7fb5806c45b56137fbd24f7dc405, d79418b06f8d409f815b08785b4577c569fcc9f6, 9e0cc7bfd046656f530b8b0909a6834ca50e42b2, 1f3a59cd32ba29563374475ddb5ed8ceaa75b7ae

## Qué se cambia

Todos los países, solo servidor. Dos archivos que son dependencia de la billetera; ninguno del módulo mismo:

- `apps/servidor/src/regalosDivoox.ts`: `saludRegalos` no cuenta como olvidado el regalo que espera con el cobro de su viaje, y `medirViajeReal` sigue la decisión del equipo cuando la hay.
- `apps/servidor/src/fundador.ts`: al rechazar el cobro, la carrera invitada vuelve al cliente y deja de darle puntos al conductor; al aprobarlo, el conductor recibe los puntos que esperaban.

El resto (metas, referidos, puntos por esperar, hitos, corte de flota y clientes de un conductor) está fuera del módulo.

Agregado en la segunda vuelta, también fuera del módulo, pero mueve dinero:

- `apps/servidor/src/metasBono.ts`: al aprobar el cobro se paga el bono de la meta donde cae el viaje, por la fecha del viaje, aunque la meta ya haya cerrado. Respeta que esté activa, su presupuesto, su cupo y un solo bono por meta y conductor. Si cumplió y no hay presupuesto o cupo, no paga y deja una alerta en Regalos.
- Tarea nueva del reloj `premios_cobro_aprobado` (`apps/servidor/src/rutas/operacion.ts` y `apps/servidor/src/viajeParaPremios.ts`): cada hora repara los premios de cobros aprobados en el último día que no se contaron porque el servidor se cayó. Hasta 10 viajes por pasada y 400 escrituras; sin nada que reparar, no escribe.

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

Qué gana: Un viaje con el cobro pendiente o rechazado deja de contar para metas, referidos, regalo por viajes, promo de carreras, puntos por esperar, hitos, corte de flota y clientes traídos. Al aprobarlo se cuenta todo, incluido el bono de la meta ya cerrada si tiene presupuesto y cupo, y el reloj repara lo que quede a medias durante un día. Al rechazarlo, la carrera invitada vuelve al cliente y se quitan sus puntos. El regalo que espera con su cobro ya no pone la salud en rojo a los siete días.

Qué puede romper: No hallé doble pago. Aprobar o rechazar dos veces responde 409, aprobar tras un rechazo cortado también, y cada premio tiene su llave única. El bono de una meta ya cerrada respeta su presupuesto y su cupo, y sin ellos deja una alerta. No hay gasto nuevo sin tope. Quedan estos límites, ninguno bloquea.

1. Aceptable, puede dejar sin pagar dinero real en casos estrechos. El reloj repara durante un día y diez viajes por hora, elegidos al azar. No repara un regalo de fidelidad o de promo si el servidor cayó entre contar el viaje y entregar el regalo. Una meta pausada al aprobar no paga ni deja alerta.
2. Aceptable, cuesta poco y está topado. Si una regla de fidelidad, la promo o el vínculo de un cliente traído se enciende después del viaje y dentro del día siguiente a la aprobación, el reloj puede contar ese viaje.
3. Aceptable, cuesta dinero real a Divoox. Un premio ya entregado no se quita al rechazar, ni el Bronce del fundador con sus días sin comisión.
4. Rama siguiente, caso estrecho. Si el aviso tardío cae después del corte de flota y luego se aprueba, la comisión entra en dos semanas. Divoox puede pagar dos veces el 3 % del socio por ese viaje. El cobro al conductor sigue topado por su deuda.
5. Rama siguiente. Con aviso tardío y rechazo, los puntos por esperar ya dados no se quitan.
6. Rama siguiente, ya pasaba antes. Un conductor de flota con saldo a favor parcial puede quedar debiendo en el corte la comisión retenida. Si luego se rechaza, le vuelve como saldo.
7. Aceptable, no saca dinero. El regalo de bienvenida sigue contando el viaje rechazado como usado.
8. Aceptable. saludSaldoClientes no tiene el mismo fallo: una revisión de más de siete días sale como «espera», no como error, y no da 503.

¿Puede esperar a la 1.0?: no

Veredicto: CUADRA (leído sobre 9e0cc7bfd04, sin correr pruebas).

## Firma de Gerencia

Aprobado por Gerencia (sesión de control) el 26 dic 2026 sobre c8621eb2837, con base en las dos autorizaciones de Richard citadas arriba, el CUADRA del tesorero y el visto bueno del revisor sobre 11c67509f99 (después solo cambiaron este papel y la bitácora). Condición: no entra a main sin el verde de la nube; «Carro de punta a punta» no corrió en la vista previa de la rama y lo tiene que correr el tren.
