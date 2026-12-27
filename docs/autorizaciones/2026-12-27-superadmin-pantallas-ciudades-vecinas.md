# Autorización para tocar Pantallas del superadmin: la tarjeta del interruptor (C-CIUDADES-VECINAS)

Módulo: superadmin-pantallas
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «SÍ a la segunda forma: cada quien conserva su ciudad, interruptor por pareja apagado de fábrica, dos sentidos, solo Moto y Carro, mismo radio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

`CiudadesVecinas.tsx`, su lugar en `SuperConfiguracion.tsx` y su guía en la ayuda interna, en español e inglés, con capturas. Todos los países; apagado de fábrica.

## Por qué

Richard, por Control (27 dic): «una persona de Valencia va a poder trabajar en Guacara y Guacara en Valencia, eso no hay problema, tienen toda la cobertura». Hoy un viaje solo se ofrece a los conductores que están en su misma ciudad, aunque el más cercano esté del otro lado.

## Riesgo y consecuencias

Es una tarjeta más en Configuración. Si fallara, las demás siguen; el reparto no depende de ella.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: jefe-operaciones, dueño del módulo superadmin-pantallas (27 dic 2026). Leí el papel, la tarjeta, su lugar en Configuración, la guía de ayuda interna, las dos rutas y su prueba. No abrí la pantalla, no corrí pruebas y no comprobé que las capturas de la ayuda estén generadas y subidas.

Qué gana: el equipo enciende y apaga una pareja sin publicar, y el cambio queda en la auditoría.

Qué puede romper:

- La tarjeta deja emparejar dos ciudades cualesquiera del mismo país. No comprueba que sean vecinas ni que el servicio esté abierto.
- Enciende sin pedir confirmación.
- La ayuda dice que cada conductor conserva su ciudad. Es cierto que la pareja no la cambia, pero su ubicación sí.
- Si la tarjeta fallara, las demás siguen. Pero el equipo se quedaría sin su forma normal de apagar la pareja.

¿Puede esperar a la 1.0?: Sí. Sin la función de despacho la tarjeta no sirve para nada, y esa función puede esperar.

Nota del autor (después de esta respuesta): el dueño leyó 000cc031090. Luego se corrigió que, al cerrar el servicio en la ciudad del viaje, el vecino deje de recibirlo, y que una ciudad de pruebas no se una con una real. Los papeles y la ayuda ahora dicen lo del dinero.

Decisión de Richard (27 dic 2026, hacia las 23:10 UTC, con botón y transmitida por Control), después de la respuesta del dueño: «Autorizo» a la pregunta «Para que los conductores de Valencia y Guacara compartan viajes, ¿autorizas romper el congelamiento de despacho, viajes y superadmin-pantallas?».
