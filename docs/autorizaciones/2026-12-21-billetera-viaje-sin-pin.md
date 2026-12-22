# Viaje sin código: el aviso «No estoy en el vehículo» pone el regalo en revisión (C-VIAJE-SIN-PIN)

Módulo: billetera
Tipo: normal
Autor: sesión del viaje sin código (Claude)
Ordenó: Richard
Cita: «quiero eliminar el código que el cliente le da a la persona… La clave sería yo mismo dándole al botón, ya tengo el pasajero… El pin es bueno, pero para paquetes… vamos a ponerlo opcional. Cuando él nace, la cuenta nace sin pin»
Commit: 2a4d36af1d

## Qué se cambia

Del módulo solo cambia `apps/servidor/src/regalosDivoox.ts`, en tres líneas de `medirViajeReal`: la lectura del viaje que ya se hacía suma una columna, «¿el pasajero avisó desde su app que no iba en el vehículo?» (una fila en la tabla nueva `reportes_no_abordo`). Si avisó, la medida lleva `pasajeroNoAbordo` y `viajeReal.ts` agrega el motivo `pasajero_no_abordo`: el regalo de ese viaje no se acredita solo y pasa a la bandeja de revisión del panel, como ya pasa con «pasajero lejos» o «sin traza». No cambia ningún monto, ni la forma de acreditar, ni los topes, ni la comisión.

El cambio entero, del que esto es una pieza: desde el 21 dic los viajes de pasajeros nacen sin código. El conductor marca «Llegué» y luego desliza «Ya tengo al pasajero». Como el código ya no prueba que el pasajero subió, el pasajero recibe «Tu viaje empezó» con el botón «No estoy en el vehículo», y ese aviso es la protección que reemplaza al código para el regalo.

## Por qué

Hasta hoy el regalo del viaje obligaba a pedir el código (C-REGALO-VIAJE-REAL), y el código era la prueba de que el pasajero iba en el vehículo. Richard ordenó quitar el código de todos los viajes de pasajeros (también los de regalo) porque los conductores llaman al pasajero, se monta y arrancan, y el código solo traba. Sin esta línea, un conductor podría iniciar un viaje de regalo sin el pasajero y el regalo se acreditaría aunque el pasajero hubiera avisado.

## Riesgo y consecuencias

Si sale mal, el peor caso es que un regalo legítimo quede en revisión en vez de acreditarse solo (lo aprueba el equipo con un botón en «Viajes pagados con saldo en revisión»). Nunca acredita de más: la línea solo agrega un motivo de revisión, no quita ninguno. La lectura es la misma consulta que ya corría (un EXISTS por índice de `operacion_id`), sin lecturas nuevas. `viajeSinPin.test.ts` mide el regalo de un viaje real con `medirViajeReal`: sin aviso no hay motivo, y con el aviso del pasajero sale `pasajero_no_abordo` (se vio en rojo quitando la línea). `regalosDivoox.test.ts` (ahora «un viaje con regalo ya NO pide código») cubre que el viaje real sin aviso se acredita igual que antes.

## Cómo se vuelve atrás

Revertir las tres líneas de `regalosDivoox.ts` y la línea de `viajeReal.ts` por el tren (unos minutos): el aviso del pasajero sigue llegando al equipo como alerta y al conductor como notificación, solo deja de frenar el regalo.

## Respuesta del dueño

Contesta: tesorero
Qué gana: El regalo sigue protegido sin el código. Si el pasajero toca «No estoy en el vehículo», el regalo de ese viaje pasa a la bandeja de revisión en vez de acreditarse solo. Eso reemplaza la prueba que daba el código y deja a los viajes con regalo igual que los demás, que ya no lo piden.
Qué puede romper: Nada que bloquee. Revisé el cambio real y corrí las dos pruebas del módulo (38 pasan). La línea solo agrega un motivo de revisión y no quita ninguno, así que no puede acreditar de más. No cambia montos, topes ni comisión. Lo que antes se acreditaba sin motivo se acredita igual, salvo si el pasajero avisó. La bandeja «Viajes pagados con saldo en revisión» ya trae el texto del nuevo motivo en español e inglés, y el detalle del motivo también está en el servidor. Riesgos menores y aceptables: un aviso falso del pasajero solo retrasa el regalo hasta que el equipo lo apruebe, y sin código un conductor deshonesto con un cómplice depende de las revisiones de viaje real (traza, distancia, teléfono del pasajero lejos), que siguen activas. Así que no hay nada que corregir antes de subir.
¿Puede esperar a la 1.0?: No. Es una sola línea de medición atada a la orden de Richard de quitar el código, y sin ella un viaje de regalo iniciado sin el pasajero se acreditaría aunque el pasajero hubiera avisado. Se revierte rápido si algo sale mal.

## Firma

Aprobado por Gerencia (sesión local_aab4a3ed), 21 dic 2026: revisé el diff de regalosDivoox.ts; solo agrega un motivo de revisión, no acredita de más, y cumple la orden de Richard de quitar el código.
