# Autorización para tocar el dinero del conductor: en efectivo tampoco se le descuenta la deuda anterior del pasajero (C-DEUDA-NUNCA-AL-CONDUCTOR)

Módulo: billetera
Tipo: normal
Autor: sesión de Gerencia (rama fase-deuda-efectivo)
Ordenó: Richard
Cita: «Sí, autorizo» (31 dic 2026), a la pregunta de devolver lo descontado a un conductor de Valencia y arreglar el fallo para todos.
Commit: (los de la rama fase-deuda-efectivo que tocan `apps/servidor/src/rutas/viajes.ts`)

## Qué se cambia

Aplica a todos los países. El cierre del viaje ya no suma la cancelación anterior del pasajero, tampoco en efectivo. La deuda no se marca cobrada, no entra al total, no se le descuenta al conductor y Divoox no la anota como recuperada. Sigue pendiente y se paga del Saldo Divoox del pasajero. El conductor afectado por la cancelación sigue recibiendo su pago al instante. Cambian los textos de la app del pasajero, el panel y las guías públicas.

## Por qué

El conductor acepta y cobra el precio que ve. La deuda aparecía al terminar y salía de sus ganancias aunque el pasajero no se la hubiera pagado. Cinco viajes en Venezuela en diciembre y uno en noviembre (solo lectura, 31 dic 2026).

## Riesgo y consecuencias

Divoox recupera menos cancelaciones: un pasajero que nunca recarga puede no pagarlas. Los viajes cerrados antes no cambian, y rechazarlos o anularlos sigue funcionando. La app del pasajero necesita su compilación para mostrar el texto nuevo; mientras tanto la app instalada deja de mostrar el cargo al pedir, porque prometía algo que ya no pasa.

## Cómo se vuelve atrás

Se revierten los commits de la rama y se publica por el tren. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Al conductor ya no se le descuenta una deuda ajena, con ninguna forma de pago. El libro y los movimientos siguen cuadrando, y el cobro desde el saldo ocurre una sola vez.
Qué puede romper: Divoox deja de recuperar las cancelaciones que entraban por viajes en efectivo. Donde el pasajero no tiene Saldo Divoox (fuera de Venezuela) no queda una vía de cobro; hoy las pendientes son de Venezuela. Una deuda pendiente también impide mudar la cuenta del pasajero a otra base y ahora puede durar más.
¿Puede esperar a la 1.0?: No. Es un descuento indebido de dinero al conductor, ya ocurrió en producción y Richard lo autorizó.
Decisión del tesorero: CUADRA (31 dic), leyendo el código y producción. Pidió que los textos no prometan recargar el saldo donde no existe; quedó corregido. Su respuesta la transcribió el autor porque el tesorero solo mira y no escribe archivos.
