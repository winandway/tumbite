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

## Cómo se vuelve atrás

Se revierte el commit. No hay tablas nuevas ni datos que deshacer. Apagar la pareja deja de compartir viajes, pero no cambia esta regla.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
