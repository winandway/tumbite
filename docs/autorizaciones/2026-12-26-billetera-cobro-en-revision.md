# Autorización para tocar la billetera: el cobro de un viaje iniciado lejos espera al equipo

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-inicio-sin-codigo-26dic)
Ordenó: Gerencia
Cita: «el cobro de ese viaje queda EN REVISIÓN por el camino que ya existe […]: no se le acredita al conductor ni se captura tarjeta o saldo adelantado hasta que el equipo lo resuelva»
Commit: 81cdfc7697c96f01483dade73242b84a37268092, 944cd7d2e3e19c1b0fdac7146113ef381cfa55e7, eafc6c2d291ed3e61c2e05af94cd0ad1311519a6

## Qué se cambia

Aplica a todos los países. Si un viaje se inicia a más de un kilómetro de la recogida y sin código, el pasajero recibe la pregunta «¿Ya vas en el viaje?». Sin su sí, si dice que no iba, o si empezó lejos y casi no hubo recorrido o tiempo, el cobro queda en revisión:

- Tarjeta: no se captura, no se acredita al conductor y la comisión sigue apartada.
- Efectivo: queda la alerta al equipo y la comisión en revisión.
- Una persona del equipo con permiso de conciliar aprueba o rechaza en el panel, con auditoría. Rechazar suelta o devuelve la tarjeta y regresa la comisión al conductor.

Archivos del módulo o de sus dependencias: `apps/servidor/src/finanzas/conductor.ts` (devolver la comisión de un cobro rechazado) y `apps/servidor/src/regalosDivoox.ts` (la medición del viaje real mira también si el pasajero confirmó). Las piezas nuevas son `apps/servidor/src/cobroEnRevision.ts` y `apps/servidor/src/cobroRetenido.ts`, con su tabla `cobros_viaje_revision`. Las alertas de olvidar iniciar entran como avisos en la lista única de señales: no apagan el crédito.

## Por qué

El revisor de calidad reprodujo un cobro completo sin pasajero: «Llegué» en la recogida, iniciar a 6,9 km y terminar enseguida cobraba el precio acordado, y el pasajero ya no podía reportarlo.

## Riesgo y consecuencias

Un conductor honesto cuyo pasajero no conteste espera su dinero hasta que el equipo resuelva. Las apps de cliente viejas no muestran la pregunta, así que esos viajes irán a revisión hasta que se actualicen. La autorización de una tarjeta dura unos siete días: si el equipo no resuelve antes, puede perderse el cobro. Un reporte que llega después de terminar no revierte solo un Saldo Divoox o un regalo ya acreditado. Los viajes iniciados cerca de la recogida se cobran como siempre.

## Cómo se vuelve atrás

Antes de revertir se resuelven en el panel los cobros pendientes, porque el código viejo no los conoce. Después se revierten los commits nombrados arriba y se publica por el tren. La tabla nueva puede quedarse.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
