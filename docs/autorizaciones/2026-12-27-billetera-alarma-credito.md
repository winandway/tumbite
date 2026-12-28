# Autorización para tocar la billetera: la alarma del libro respeta el crédito del conductor (C-LIBRO-NEGATIVO-CON-CREDITO)

Módulo: billetera
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic, rama fase-alarma-libro-credito-27dic)
Ordenó: Richard
Cita: «Autorizo» (27 dic 2026, con botón, transmitida por Control de Gerencia. La pregunta fue: «¿Autorizas romper el congelamiento de billetera para que la alarma de dinero no se ponga en rojo cuando un conductor usa el crédito de comisión que tú aprobaste?».)
Commit: (el de la rama fase-alarma-libro-credito-27dic que trae este papel)

## Qué se cambia

Todos los países. Solo la alarma: no toca saldos, límites, comisiones ni reservas. Una pieza nueva, `finanzas/negativosLibro.ts`, decide qué saldo bajo cero es un error, y la usan las dos que lo miraban por su cuenta: la conciliación del reloj (`finanzas/reloj.ts`) y la salud (`saludLibro`, en `internacional/libro.ts`). El prepago de un conductor es error solo si pasa de su crédito. El resultado guardado dice cuáles cuentas están en error; la salud pública no.

Siguen siendo error desde el primer centavo «reservado» y «punto», y el prepago de quien no es conductor, de quien nunca tuvo saldo o de otra moneda u otro país.

## Por qué el tope no es el límite de hoy

El límite de hoy baja a cero por un retiro pendiente, una señal grave, un regalo en revisión, la pausa de la flota o al cambiar de ciudad. Quien se endeudó bien ayer saldría en rojo hoy. Por eso se compara con lo que se le pudo prestar: el mayor límite entre sus ciudades de ese país y esa moneda, o el tope de su flota, sin esos frenos. Si el límite de la ciudad se bajó después de su último cargo, vale al menos el de fábrica, porque el anterior no se guarda.

## Por qué

La salud de producción marca error desde las 00:24 UTC del 28 dic por un conductor que usó su crédito dentro de lo permitido. Una alarma en rojo sin motivo tapa la que sí importe.

## Riesgo y consecuencias

El riesgo es callar un error de verdad. Cualquier cargo equivocado a un conductor (doble cargo, retiro, reverso, anulación o ajuste) que lo deje bajo cero sin pasar del tope ya no enciende esta alarma: no mira el concepto. El tope es generoso, lo máximo que se le pudo prestar: sirve para una alarma, no para decidir dinero. Un conductor con dos ciudades se mide con la de límite mayor. Al revés, si una ciudad con límite mayor que el de fábrica lo baja, sus deudores altos saldrían en rojo sin haber error. Y si se apaga el crédito de una ciudad, o el conductor sale de su flota, con una deuda bien hecha, el siguiente cargo pone en rojo toda la deuda, no solo lo nuevo (revisor). No agrega escrituras y conserva la única pasada por el libro.

## Cómo se vuelve atrás

Se revierte el commit y se publica por el tren. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: tesorero

Dueño del módulo billetera, 27 dic 2026. Leí el commit 5e4da0efc98 contra la rama principal, la regla nueva, sus pruebas, el crédito del conductor, el régimen de flota y los cargos principales al saldo. No ejecuté nada.

Qué gana: la alarma deja de ponerse en rojo cuando un conductor usa su crédito dentro de lo prestado, y las dos puertas deciden igual. El equipo puede ver qué cuentas están en error sin que la salud pública las muestre. No cambian saldos, límites, comisiones ni reservas.

Qué puede romper: ningún saldo. Puede callar un error real de hasta 10 dólares por conductor, o 50 en flota, y más donde la ciudad tenga un límite mayor. Vale para cualquier causa (doble cargo, retiro, reverso, anulación o ajuste), no solo comisión, y también para conductores con el crédito frenado. El tope es el mayor entre todas sus ciudades, incluidas las de viajes viejos, así que apagar el crédito en una puede no notarse. Una flota de un socio desactivado conserva su tope. Volver a guardar el límite de una ciudad devuelve el margen de fábrica. Al revés, puede dar un rojo falso si se baja un límite que era mayor que el de fábrica.

¿Puede esperar a la 1.0?: No. Una alarma de dinero en rojo sin motivo tapa la siguiente que sí importe.

Decisión del tesorero: ACEPTO, con la condición de que estos riesgos queden escritos en el papel y en el candado. Para después: que la alarma solo tolere saldo negativo que venga de comisiones.
