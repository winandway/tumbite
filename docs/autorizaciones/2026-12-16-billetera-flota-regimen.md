# Autorización: billetera · la forma de cobro de la flota (C-FLOTA-REGIMEN)

Módulo: billetera
Tipo: normal
Riesgo: alto (dinero de conductores y de Divoox)
Autor: sesión «flota-regimen» (rama fase-flota-regimen)
Ordenó: Richard (por Gerencia, 16 dic 2026)
Cita: «Si una persona que está registrada en El Vigía normal se llega a pasar para la flota de Luis… se le borrarían los $5 y automáticamente comenzaría a trabajar… que cada uno quede con el régimen de pago y de cobro de él, que automáticamente si tienen saldo se les borra y quedan con que ya pueden comenzar a trabajar y que semanalmente van a pagar lo que hayan trabajado»
Autorizó: Gerencia, por escrito en el encargo a esta sesión: «Esto autoriza romper el congelamiento de la billetera solo para este cambio».
Interruptor: «Cobro semanal de las flotas» en Configuración (`config.flota_cobro_semanal`), APAGADO de fábrica. Lo enciende Richard.
Países: todos los que tienen saldo prepago en dólares (hoy Venezuela) · servidor, superadmin y panel del socio
Commit: (el de la rama fase-flota-regimen que trae este papel)

## Qué se cambia

En `creditoConductor.ts` (dependencia de la billetera), el crédito de un conductor que está en la flota de un Socio de Flota es el tope de la flota, 50 USD por carro, aunque nunca haya tenido saldo; y es 0 mientras esté pausado por el corte del jueves (solo con el interruptor encendido). Los frenos antifraude de siempre siguen primero.

En `saldoConductores.ts`, el regalo de arranque no se da (ni solo ni a mano) a quien está en una flota, y su ficha dice «en una flota» en vez de «pendiente».

Nuevo `flotaRegimen.ts`: al entrar a la flota (por su código o porque el equipo lo agrega desde el superadmin) el saldo de regalo o promoción que le quedaba se pone en cero con un asiento del libro `paso_flota` (referencia única por alta); lo que cargó con su dinero no se toca y paga primero sus comisiones. El reloj, cada hora y solo con el interruptor encendido, deja el recordatorio del miércoles y el corte del jueves (una fila por conductor y semana) y avisa al conductor.

## Por qué

Luis Alfredo, el Socio de Flota de El Vigía, está sumando conductores que ya estaban registrados y no usaron su código. Richard ordenó que pasen a la forma de cobro de la flota: sin el regalo, trabajando sin recargar y pagando cada semana lo que trabajaron (documento Divoox-Socio-de-Flota-panel-y-reglas.pdf).

## Riesgo y consecuencias

Si sale mal: a un conductor de la flota se le podría borrar algo que era suyo (la cuenta da el regalo como gastado primero y, ante la duda, deja el dinero con él), o podría trabajar con más crédito del debido (el tope es 50 USD por carro; con eso Divoox financia como mucho 50 USD de comisiones por carro). Toca solo a los conductores de las flotas (hoy, los de Luis Alfredo en El Vigía). Con el interruptor apagado nadie se pausa por el corte. No hay cobros automáticos: pagar sigue siendo la recarga de siempre, confirmada por el Gerente de Zona o por Divoox.

## Cómo se vuelve atrás

Apagar el interruptor levanta todas las pausas del corte al instante. Para quitar el crédito de la flota y la exclusión del regalo: revertir el commit y publicar por el tren. Los asientos `paso_flota` quedan en el libro como historial; si hiciera falta devolver un regalo borrado, se carga a mano con la doble firma de siempre.

Aprobado-por: Gerencia (sesión Gerencia de relevo, 16 dic 2026; orden de Richard en el chat de Gerencia, citada en el papel)
Cambio: 5f788ea9a8

## Anexo: las decisiones de Richard del 16 dic 2026 (por Gerencia, «todo eso está bien»)

Qué cambia además en la billetera, solo para los conductores de flota y sus socios:

- La comisión de un conductor de flota es el 15 % del viaje (no la de su ciudad), y antes de la fecha de inicio de Configuración (de fábrica el viernes 18 dic, 00:00 de Venezuela) no se le aparta ninguna: es de gracia.
- El corte del jueves cuenta solo lo trabajado desde la fecha de inicio y desde que entró a la flota.
- Con el interruptor encendido, cada jueves el reloj suma al saldo del socio su 3 % (3 de los 15 puntos de la comisión) de los cortes que su flota ya pagó. Es el único asiento que el sistema escribe solo, una vez por corte, y solo a favor del socio. Apagar el interruptor lo frena.

Riesgo: un socio cobraría un 3 % de algo que no se pagó si un pago se revirtiera después; se ve en su libro con la referencia del corte y se corrige con la doble firma de siempre. Vuelta atrás: apagar el interruptor (frena cortes, pausas y el 3 %) o revertir el commit por el tren.

Aprobado-por: Gerencia (anexo; sesión Gerencia de relevo, 16 dic 2026; decisiones de Richard en el chat de Gerencia: «todo eso está bien» y la fecha de inicio «a partir del día jueves después de las 12 de la noche»)
Cambio: 813fac4b95
