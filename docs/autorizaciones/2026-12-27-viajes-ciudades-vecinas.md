# Autorización para tocar Viajes: el conductor libre ve el viaje de la ciudad vecina (C-CIUDADES-VECINAS)

Módulo: viajes
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «SÍ a la segunda forma: cada quien conserva su ciudad, interruptor por pareja apagado de fábrica, dos sentidos, solo Moto y Carro, mismo radio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

`rutas/viajes.ts`: las dos preguntas con las que un conductor libre mueve un viaje que espera. `rutas/viajeDirecto.ts`: el código encuentra también al conductor de la vecina que está al lado. `rutas/viajesFijos.ts`: el conductor de confianza de la vecina cuenta. Todos los países; apagado de fábrica.

## Por qué

Richard, por Control (27 dic): «una persona de Valencia va a poder trabajar en Guacara y Guacara en Valencia, eso no hay problema, tienen toda la cobertura». Hoy un viaje solo se ofrece a los conductores que están en su misma ciudad, aunque el más cercano esté del otro lado.

## Riesgo y consecuencias

El precio, la comisión y el pago del viaje no se tocan: salen de la ciudad del viaje. La tarifa dinámica sigue contando solo a los conductores de su ciudad. Si la pregunta previa dejara de ser una condición necesaria, habría viajes sin mover (C-DESPACHO-LIVIANO): las dos usan la misma pieza.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
