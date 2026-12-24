# Billetera · El PIN del Gerente reserva el intento antes de comparar

Módulo: billetera
Tipo: normal
Autor: sesión Optimización integral de Divoox (Claude M5), rama fase-pin-gerente-reservado-24dic
Ordenó: Richard
Cita: «Realiza una auditoría integral de seguridad y fortalece… prevención de fraudes, suplantación de identidad… y manipulación de saldos, tarifas y comisiones»
Commit: 5e320e13c5884eb421de18f8dbc79e5ebeff8e22

## Qué se cambia

`apps/servidor/src/agentesCaja.ts` (`exigirPin`) y `apps/servidor/src/gerentesOperaciones.ts` (`exigirPinOperador`). El PIN de cuatro números que el Gerente de Zona y su Gerente de Operaciones escriben antes de pagar un retiro o vender saldo. Hoy se lee el contador de equivocados, se compara el PIN y después se suma. Con el cambio, el intento se suma en la misma sentencia que comprueba el tope y el bloqueo, y solo entonces se compara. El acierto borra la cuenta, como siempre. No cambia ningún monto, tope, comisión ni tabla.

## Por qué

La auditoría de seguridad del 24 de diciembre encontró que varias peticiones a la vez leen el mismo contador: la prueba mandó veintinueve PIN equivocados y el correcto al final de la misma ráfaga, y el correcto pasó. El tope de cinco equivocados no se cumplía ante una ráfaga. Es el mismo fallo que ya se corrigió ese día, fuera de la billetera, en el código de recuperar la cuenta, el del celular y el PIN de entrega (C-INTENTO-RESERVADO).

## Riesgo y consecuencias

Toca la puerta de todo pago y toda venta de saldo de los Gerentes de todos los países. Si saliera mal, un Gerente con su PIN correcto no podría pagar ni vender (se vería como «panel bloqueado» o «PIN equivocado»), o un PIN equivocado no contaría. Las pruebas que ya existían sobre Gerentes pasan con el cambio (119 en diez archivos), más ocho nuevas en `pinGerenteReservado.test.ts`; tres de ellas fallan con el código anterior. Dos casos que el dueño pidió cerrar y quedaron cubiertos: con cuatro equivocados previos, el PIN correcto todavía pasa, también si se envía dos veces a la vez (uno pasa y el otro ve «bloqueado» o pasa, nunca queda el panel trabado por un acierto); y un contador que llegó al tope sin la marca de bloqueo queda bloqueado a la vista del equipo, nunca a medias.

## Cómo se vuelve atrás

Revertir el commit de esta rama por Trenes. No hay migración ni datos que deshacer: las columnas `pin_fallidos` y `bloqueado_en` son las mismas. Tarda lo que una publicación normal.

## Respuesta del dueño

Contesta: tesorero
Qué gana: el tope de cinco equivocados se cumple también ante ráfagas, en el PIN del Gerente y en el de su Gerente de Operaciones; protege pagos de retiros y ventas de saldo. No cambia montos, comisiones ni tablas.
Qué puede romper: el mensaje ante un doble envío y el estado «tope sin marca de bloqueo»; los dos quedaron cerrados en el código y con prueba tras la revisión.
¿Puede esperar a la 1.0?: No. Entra por tren normal; no es emergencia.
