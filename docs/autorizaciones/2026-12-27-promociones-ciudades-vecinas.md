# Autorización para tocar Promociones: los bonos por meta entre ciudades que comparten conductores (C-CIUDADES-VECINAS)

Módulo: promociones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Richard
Cita: «Solo los de su ciudad» (Richard, 27 dic 2026, hacia las 23:10 UTC, con botón y transmitida por Control), a la pregunta «Cuando un conductor de Guacara haga viajes en Valencia, ¿puede cobrar también los bonos por meta de Valencia?». La opción decía: «Cada quien cobra los bonos de la ciudad donde está registrado, y todos sus viajes le cuentan para esa meta. Hay que construir ese ajuste.»
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

`metasBono.ts`, solo quién cobra una meta y qué viajes le cuentan, y solo entre dos ciudades con pareja guardada. La ciudad registrada es la de su cuenta (`usuarios.zona_id`), no la de la ficha, que se mueve con el GPS. Un viaje que ya se usó en un bono cobrado en una no vuelve a contar en la otra; se usó si se hizo en la ciudad de ese bono o si los viajes hechos en ella no alcanzaban. No cambian el monto, el presupuesto, el cupo ni el asiento del libro. No se toca billetera ni Conductor Fundador. Todos los países; sin pareja guardada, igual que antes.

## Por qué

Con dos ciudades unidas, el vecino podía cobrar un bono que no veía en su app, del presupuesto de la otra ciudad, y ese viaje no le sumaba en la suya.

## Riesgo y consecuencias

Mueve dinero: decide quién cobra un bono. Lo ya cobrado no se toca. Al guardar una pareja, quien iba a medias en una meta de la vecina deja de avanzar en ella: esos viajes pasan a contar en la de su ciudad, si hay una. La regla sigue valiendo aunque la pareja se apague, para que esos viajes no salten de una ciudad a la otra. Si alguien cambia de ciudad registrada con una meta cumplida y todavía sin pagar (el pago tarda como un minuto, o más si su cobro está en revisión), cobra la de su ciudad nueva. Las metas de la misma ciudad siguen como hoy: un viaje cuenta para todas las que le toquen. Quien está registrado en una tercera ciudad sigue como hoy: solo cobra por los viajes hechos en la ciudad de la meta.

Corregido el 27 dic tras el primer NO del tesorero: los viajes de la pareja le contaban a cualquiera, también al registrado en otra ciudad, y con tres ciudades en cadena un viaje podía dar dos bonos. En el segundo repaso apareció un pago de menos: a quien, registrado en otra ciudad, cumplía en las dos se le pagaba una sola. También quedó corregido.

Hueco conocido, sin corregir: un viaje podría pagar en las dos ciudades si el conductor cambia dos veces de ciudad registrada (por ejemplo Valencia, Guacara, Valencia) dentro de las fechas de tres metas repartidas entre las dos. El conductor puede cambiarla él mismo, desconectado y sin viaje en curso, una vez cada 24 horas. Se evita no poniendo metas con fechas cruzadas en dos ciudades unidas.

## Cómo se vuelve atrás

Se revierte el commit. No hay tablas nuevas ni datos que deshacer. Apagar la pareja deja de compartir viajes, pero no cambia esta regla.

## Respuesta del dueño

Contesta: tesorero, dueño del módulo promociones (27 dic 2026). ACEPTO el commit bfa861cde63daf74dd6ba962a34ba1b47bc31cba. Leí el cambio y sus pruebas, corrí ciudades vecinas, metas, cobro en revisión y reloj (85 en verde), repetí mis casos en una copia y miré el plan de la consulta; no comprobé producción, la app, el costo de las consultas ni la batería completa.

Qué gana: cada conductor de dos ciudades unidas cobra la meta de su ciudad y le cuentan los viajes de ambos lados; quien no es de ninguna sigue cobrando como hoy.

Qué puede romper: en casos raros un viaje puede pagar dos veces (dos cambios de ciudad registrada dentro de las fechas de las metas, un cobro resuelto después o un viaje sobrante al cambiar de ciudad); quedan anotados.

¿Puede esperar a la 1.0?: No, si se van a unir ciudades: sin este ajuste se pagarían bonos a quien no toca. Los casos raros sí pueden esperar.
