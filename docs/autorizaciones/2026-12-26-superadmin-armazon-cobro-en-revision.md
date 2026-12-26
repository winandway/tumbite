# La campana del superadmin avisa cuando un cobro de viaje espera al equipo

Módulo: superadmin-armazon
Tipo: normal
Autor: desarrollador (rama fase-inicio-sin-codigo-26dic)
Ordenó: Gerencia
Cita: «La campana del superadmin avisa cuando entra un cobro de viaje en revisión (contador en el menú donde vive esa pantalla, por el mecanismo de contadores que ya existe; sin escribir por mirar)»
Commit: dcba9d3844f4488d3c6289eb75e827bfc9265541

## Qué se cambia

En `apps/panel/src/panel/armazon/avisosCampana.ts` entra un tipo de aviso más, `cobro_viaje`, con su texto en español, inglés y chino, y su enlace a «Cobros de viajes en revisión» dentro de Regalos de Divoox. No cambia el menú, su orden ni ningún aviso que ya existía. Aplica a todos los países.

## Por qué

La autorización de una tarjeta dura unos siete días. Sin aviso, un cobro en revisión podía vencer sin que nadie lo viera.

## Riesgo y consecuencias

Es bajo: si el enlace o el texto fallaran, el aviso saldría mal en la campana del equipo; no toca a clientes ni a conductores, ni mueve dinero. El servidor solo lee.

## Cómo se vuelve atrás

Se revierte el commit nombrado arriba y se publica por el tren. El servidor puede seguir mandando el aviso: un tipo que la campana no conoce sale con el texto general.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
