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

No se toca cómo se calculan el precio, la comisión ni el pago: salen de la ciudad del viaje. Encendida, además, mueve dinero sin cambiar sus cálculos: los días sin cobro del Conductor Fundador van con el conductor y la parte del Gerente sale del equipo del conductor. Los bonos por meta los decidió Richard el 27 dic («Solo los de su ciudad»): van en el papel de promociones. El interruptor lo enciende Control. La tarifa dinámica sigue contando solo a los conductores de su ciudad. Si la pregunta previa dejara de ser una condición necesaria, habría viajes sin mover (C-DESPACHO-LIVIANO): las dos usan la misma pieza.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: jefe-operaciones, dueño del módulo viajes (27 dic 2026). Leí el papel, los cambios en las preguntas del conductor libre, en el viaje directo y en el conductor de confianza, y la parte de metas, fundador y equipos que toca dinero. No corrí pruebas ni probé un viaje de punta a punta. No miré producción.

Qué gana: el pasajero puede conseguir un conductor de la ciudad vecina que esté al lado. El conductor de confianza y el viaje directo con código también lo encuentran. Con el radio de hoy serán pocos casos.

Qué puede romper:

- **Apagado:** las preguntas con las que el conductor libre mueve un viaje en espera cambian de forma. Si fallan, hay viajes que se quedan sin mover.
- **Metas con bono:** un viaje hecho en la ciudad vecina no cuenta para la meta de la ciudad del conductor. Sí cuenta para la meta de la vecina, que puede pagarle de su presupuesto un bono que él no veía.
- **Comisión:** se cobra la de la ciudad del viaje. Si es distinta de la suya, el conductor gana distinto sin haberse movido de ciudad.
- **Gerentes:** la parte sale por el equipo del conductor. El Gerente de la ciudad donde se hizo el viaje no la recibe si ese conductor no es de su equipo.
- **Carreras invitadas:** no le llegan al conductor de la vecina. Eso no cambia.

¿Puede esperar a la 1.0?: Sí. Además, antes de encender cualquier pareja hay que decidir qué pasa con las metas con bono y con la comisión entre ciudades. Es dinero.

Nota del autor (después de esta respuesta): el dueño leyó 000cc031090. Luego se corrigió que, al cerrar el servicio en la ciudad del viaje, el vecino deje de recibirlo, y que una ciudad de pruebas no se una con una real. Los papeles y la ayuda ahora dicen lo del dinero.

Decisión de Richard (27 dic 2026, hacia las 23:10 UTC, con botón y transmitida por Control), después de la respuesta del dueño: «Autorizo» a la pregunta «Para que los conductores de Valencia y Guacara compartan viajes, ¿autorizas romper el congelamiento de despacho, viajes y superadmin-pantallas?».

Nota del autor (28 dic 2026 UTC, después de la respuesta del dueño): la nube encontró que el sondeo del conductor libre leía de más aun con todo apagado (48 filas estimadas; el tope es 40). Ahora, si su ciudad no tiene pareja encendida, hace la misma consulta de antes; si la tiene, mira también la vecina. No cambia a quién se le ofrece un viaje.
