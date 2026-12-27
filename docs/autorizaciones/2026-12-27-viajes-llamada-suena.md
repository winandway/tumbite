# Autorización para tocar un módulo congelado

Módulo: viajes
Tipo: normal
Autor: desarrollador (rama fase-llamada-que-suena-27dic)
Ordenó: Gerencia
Cita: «si quien llama cuelga, el aviso del otro teléfono debe callarse… El servidor es de avisos y viajes, bajo la carta: separa ese cambio en su commit, lo más chico posible»
Commit: el del servidor en la rama fase-llamada-que-suena-27dic (C-LLAMADA-SUENA)

## Qué se cambia

apps/servidor/src/rutas/llamadaApp.ts: el aviso de la llamada pide el canal «llamada» y lleva su etiqueta; y al colgar quien llamaba antes de que le contesten, se avisa la perdida al otro. El mismo cambio va en apps/servidor/src/camiones/llamada.ts y apps/servidor/src/flexComprador/index.ts. No cambian los estados de la llamada, ni quién puede llamar, ni qué número se ve.

## Por qué

Contado en producción por Gerencia: 79 de 158 llamadas por la app las colgó quien llamaba sin respuesta. El aviso suena una vez, cerca de un segundo. Las apps nuevas traen un timbre de 42 segundos, y sin este cambio el servidor no lo usaría ni podría callarlo cuando quien llama cuelga.

## Riesgo y consecuencias

Bajo. Colgar no espera el aviso en producción (va después de responder) y un fallo del aviso no frena el colgar. A los teléfonos con las apps de hoy no les cambia nada: no declaran el canal. No toca dinero ni tablas.

## Cómo se vuelve atrás

Revertir el commit del servidor (git revert) y publicar: tarda lo que una publicación normal. Las apps nuevas siguen funcionando: reciben la llamada por el canal de siempre y timbran solo con la pantalla del viaje abierta.

## Respuesta del dueño

<!-- La escribe el dueño o el suplente del módulo, nunca el autor. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
