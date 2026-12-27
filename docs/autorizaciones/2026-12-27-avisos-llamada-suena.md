# Autorización para tocar un módulo congelado

Módulo: avisos
Tipo: normal
Autor: desarrollador (rama fase-llamada-que-suena-27dic)
Ordenó: Gerencia
Cita: «si quien llama cuelga, el aviso del otro teléfono debe callarse… El servidor es de avisos y viajes, bajo la carta: separa ese cambio en su commit, lo más chico posible»
Commit: el del servidor en la rama fase-llamada-que-suena-27dic (C-LLAMADA-SUENA)

## Qué se cambia

apps/servidor/src/notificaciones.ts: un aviso puede llevar una etiqueta, y dos con la misma son uno solo en el teléfono. Función nueva avisarLlamadaPerdida: manda «Llamada perdida», callada y con la etiqueta de la llamada, solo a los teléfonos que declararon ese canal. Los demás avisos salen idénticos.

## Por qué

Contado en producción por Gerencia: 79 de 158 llamadas por la app las colgó quien llamaba sin respuesta. El aviso suena una vez, cerca de un segundo. Las apps nuevas traen un timbre de 42 segundos, y sin este cambio el servidor no lo usaría ni podría callarlo cuando quien llama cuelga.

## Riesgo y consecuencias

Bajo. Es un pedido más a Expo y una lectura de los teléfonos de esa persona, solo cuando cuelga quien llamaba sin respuesta. No escribe filas si sale bien; si Expo falla, suma en el conteo de fallos de siempre. Si llegara antes que el aviso de la llamada, el teléfono podría timbrar hasta 42 segundos de más con la app cerrada. No toca dinero, tablas ni permisos.

## Cómo se vuelve atrás

Revertir el commit del servidor (git revert) y publicar: tarda lo que una publicación normal. Las apps nuevas siguen funcionando: reciben la llamada por el canal de siempre y timbran solo con la pantalla del viaje abierta.

## Respuesta del dueño

<!-- La escribe el dueño o el suplente del módulo, nunca el autor. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
