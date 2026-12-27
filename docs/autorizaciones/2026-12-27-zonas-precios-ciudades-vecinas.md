# Autorización para tocar Zonas: la pareja de ciudades que comparten reparto (C-CIUDADES-VECINAS)

Módulo: zonas-precios
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «SÍ a la segunda forma: cada quien conserva su ciudad, interruptor por pareja apagado de fábrica, dos sentidos, solo Moto y Carro, mismo radio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

Archivo nuevo `ciudadesVecinas.ts`: la regla única y las parejas guardadas en `config`. No hay tablas nuevas. No toca zonas, tarifas ni tabuladores. Todos los países; apagado de fábrica.

## Por qué

Richard, por Control (27 dic): «una persona de Valencia va a poder trabajar en Guacara y Guacara en Valencia, eso no hay problema, tienen toda la cobertura». Hoy un viaje solo se ofrece a los conductores que están en su misma ciudad, aunque el más cercano esté del otro lado.

## Riesgo y consecuencias

Una pareja mal elegida (dos ciudades lejanas) cambia poco, porque el radio no crece. Solo acepta ciudades que existen, distintas y del mismo país.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer. La regla de los bonos por meta sigue mirando la pareja aunque esté apagada (papel de promociones).

## Respuesta del dueño

Contesta: investigador, dueño del módulo zonas-precios (27 dic 2026). ACEPTO. Leí el papel, el candado, la pieza de ciudades vecinas y el diff; corrí su prueba suelta (23 de 23 en verde); no comprobé producción, la pantalla, las otras pruebas ni las monedas de las ciudades reales.

Qué gana: en Moto y Carro, el conductor cercano de la ciudad vecina puede tomar el viaje, sin cambiar precio, tarifas, zonas ni distancia máxima.

Qué puede romper: una pareja mal elegida sigue contando para los bonos aunque se apague, y la tarifa dinámica no cuenta a los conductores de al lado.

¿Puede esperar a la 1.0?: No. Richard ya lo autorizó, nace apagado y se enciende pareja por pareja.
