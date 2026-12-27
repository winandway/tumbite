# Autorización para tocar Despacho: dos ciudades vecinas comparten conductores (C-CIUDADES-VECINAS)

Módulo: despacho
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «SÍ a la segunda forma: cada quien conserva su ciudad, interruptor por pareja apagado de fábrica, dos sentidos, solo Moto y Carro, mismo radio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

`operaciones.ts`: los candidatos de un viaje, aceptar, el conductor de confianza y «quién recibe pago móvil» miran la ciudad del viaje y, con la pareja encendida, la vecina; el tiempo real se pregunta en las dos ciudades y la oferta sale por el canal de la ciudad del conductor. `sinConductoresCerca.ts`: «hay conductor cerca» mira las mismas ciudades. `preguntaCorta.ts`: la pregunta corta del conductor libre. `mudanza.ts`: la pareja llega a la base de cada estado. `rutas/servicios.ts`: las dos rutas del interruptor. Todos los países; apagado de fábrica.

## Por qué

Richard, por Control (27 dic): «una persona de Valencia va a poder trabajar en Guacara y Guacara en Valencia, eso no hay problema, tienen toda la cobertura». Hoy un viaje solo se ofrece a los conductores que están en su misma ciudad, aunque el más cercano esté del otro lado.

## Riesgo y consecuencias

Con la pareja encendida, a un conductor le pueden llegar viajes de la ciudad de al lado, dentro del mismo radio. Si una de las consultas quedara fuera, le sonaría un viaje que no puede aceptar: por eso la regla es una sola pieza. El riesgo mayor es de carga: una forma mal escrita recorría a todos los conductores del país en cada vuelta, aun apagada; se encontró aquí, se corrigió y quedó una prueba que lee el plan de cada consulta. Apagada, cambia la forma de esas consultas y suma una búsqueda en `config`; el revisor comparó once con las de main en una base local de prueba y entran igual, por la ciudad. Encendida, además, mueve dinero sin cambiar sus cálculos: los días sin cobro del Conductor Fundador van con el conductor y la parte del Gerente sale del equipo del conductor. Los bonos por meta los decidió Richard el 27 dic («Solo los de su ciudad»): van en el papel de promociones. El interruptor lo enciende Control.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: jefe-operaciones, dueño del módulo despacho (27 dic 2026). Leí la carta, el candado, el papel, el código cambiado y la pieza de ciudades vecinas. No corrí pruebas, no medí las consultas y no miré producción, salud ni canario. El color del módulo (rojo) es el del archivo de módulos, no una medición de hoy.

Qué gana: con una pareja encendida, un conductor parado en una ciudad puede recibir un viaje de Moto o Carro pedido en la otra, si está dentro del radio. Se gana poco. Los centros están a unos dieciséis kilómetros y el radio de fábrica llega como mucho a siete en Moto y diez en Carro. Además, cuando el conductor cruza a la cobertura de la otra ciudad, el sistema ya le cambia la ciudad por su ubicación. Solo sirve a quien está cerca del límite sin haber cruzado.

Qué puede romper:

- **Apagado:** las consultas que buscan conductores cambian de forma aunque nadie encienda nada. Si una quedara mal, se afecta el reparto de todas las ciudades, no solo de la pareja. Hay una prueba que lee el plan de las consultas; no la corrí.
- **Encendido:** un conductor recibe viajes de la ciudad de al lado, con la tarifa y la comisión de esa ciudad.
- **Al apagar:** quien tenga en pantalla una oferta de la vecina ya no podrá aceptarla.
- **Fuera del cambio:** los conductores de visita de otro estado y el llamado a los desconectados siguen solo en la ciudad del viaje.
- **Entre estados:** la pantalla deja encender la pareja. Con bases separadas por estado, no juntaría a nadie y no avisa.

¿Puede esperar a la 1.0?: Sí. No arregla nada roto, gana poco con el radio de hoy y toca un módulo que sigue en rojo.

Nota del autor (después de esta respuesta): el dueño leyó 000cc031090. Luego se corrigió que, al cerrar el servicio en la ciudad del viaje, el vecino deje de recibirlo, y que una ciudad de pruebas no se una con una real. Los papeles y la ayuda ahora dicen lo del dinero.

Decisión de Richard (27 dic 2026, hacia las 23:10 UTC, con botón y transmitida por Control), después de la respuesta del dueño: «Autorizo» a la pregunta «Para que los conductores de Valencia y Guacara compartan viajes, ¿autorizas romper el congelamiento de despacho, viajes y superadmin-pantallas?».
