# Autorización para tocar Común: el permiso de las dos rutas nuevas (C-CIUDADES-VECINAS)

Módulo: comun
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «SÍ a la segunda forma: cada quien conserva su ciudad, interruptor por pareja apagado de fábrica, dos sentidos, solo Moto y Carro, mismo radio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-ciudades-vecinas-27dic que traen este papel)

## Qué se cambia

`packages/compartido/src/rutasAdmin.ts`: `GET` y `PUT /admin/ciudades-vecinas`, con los permisos de Configuración que ya existen (ver y editar). Todos los países; apagado de fábrica.

## Por qué

Richard, por Control (27 dic): «una persona de Valencia va a poder trabajar en Guacara y Guacara en Valencia, eso no hay problema, tienen toda la cobertura». Hoy un viaje solo se ofrece a los conductores que están en su misma ciudad, aunque el más cercano esté del otro lado.

## Riesgo y consecuencias

Sin estas líneas la ruta queda cerrada para el equipo. No cambia ningún permiso existente.

## Cómo se vuelve atrás

Se apaga el interruptor de la pareja y vale en la siguiente vuelta, sin publicar. Si fallara apagado, se revierte el commit. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad, dueño de «comun», 27 dic 2026.

Qué gana: el equipo con permiso de Configuración puede ver y cambiar las parejas de ciudades que comparten conductores de Moto y Carro. Son dos rutas nuevas con los permisos que ya existen (`config.ver` y `config.editar`) y alcance de configuración.

Qué puede romper: estas líneas no cambian ningún permiso existente. Lo que puede salir mal es lo que abren: quien tenga `config.editar` puede encender una pareja, y eso mueve dinero entre ciudades (el porcentaje del Gerente y los bonos por meta). Si fallan las líneas, la ruta queda cerrada al equipo y el reparto sigue como hoy.

¿Puede esperar a la 1.0?: No. Es un pedido de Richard transmitido por Control el 27 dic y entra apagado de fábrica. Condición: no se enciende ninguna pareja hasta que Richard decida sobre el Gerente, los bonos por meta y los días sin cobro.

Nota del autor (después de esta respuesta): Richard contestó el 27 dic, por Control. Los bonos por meta: «Solo los de su ciudad», ya construido (papel de promociones). El interruptor lo enciende Control.
