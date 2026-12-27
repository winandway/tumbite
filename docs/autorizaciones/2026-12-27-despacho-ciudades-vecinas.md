# Autorización para tocar Despacho: dos ciudades vecinas comparten conductores (C-CIUDADES-VECINAS)

Módulo: despacho
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «SÍ a la segunda forma: cada quien conserva su ciudad, interruptor por pareja apagado de fábrica, dos sentidos, solo Moto y Carro, mismo radio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

`operaciones.ts`: los candidatos de un viaje, aceptar, el conductor de confianza y «quién recibe pago móvil» miran la ciudad del viaje y, con la pareja encendida, la vecina; el tiempo real se pregunta en las dos ciudades y la oferta sale por el canal de la ciudad del conductor. `sinConductoresCerca.ts`: «hay conductor cerca» mira las mismas ciudades. `rutas/servicios.ts`: las dos rutas del interruptor. Todos los países; apagado de fábrica.

## Por qué

Richard, por Control (27 dic): «una persona de Valencia va a poder trabajar en Guacara y Guacara en Valencia, eso no hay problema, tienen toda la cobertura». Hoy un viaje solo se ofrece a los conductores que están en su misma ciudad, aunque el más cercano esté del otro lado.

## Riesgo y consecuencias

Con la pareja encendida, a un conductor le pueden llegar viajes de la ciudad de al lado, dentro del mismo radio. Si una de las consultas quedara fuera, le sonaría un viaje que no puede aceptar: por eso la regla es una sola pieza. El riesgo mayor es de carga: una forma mal escrita recorría a todos los conductores del país en cada vuelta, aun apagada; se encontró aquí, se corrigió y quedó una prueba que lee el plan de cada consulta. Apagada, son una lectura más de `config` por consulta.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
