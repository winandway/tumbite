# Autorización para tocar Driver: el aviso y la tarjeta de lo que se pidió otra vez abren directo esa foto (C-PEDIDO-SE-SUBE)

Módulo: app-driver
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic, rama fase-driver-pedido-abre-foto-26dic)
Ordenó: Richard
Cita: «cuando a una persona se le pide un documento nuevamente, queda atascada y no puede subir el otro documento… hacer un reset donde le quede faltando un documento y que lo suba… vamos a desatascarlos a todas las personas que tengan ese problema» (26 dic 2026, según lo pasó Control de Gerencia a esta sesión)
Commit: (los de la rama fase-driver-pedido-abre-foto-26dic que traen este papel)

## Qué se cambia

Todos los países. Una pantalla nueva en Driver (`vehiculo/PedidoDeNuevo.tsx`) con solo lo que el equipo pidió otra vez de su vehículo o el seguro, su motivo y los botones «Tomar foto» y «Subir archivo». La abren el aviso tocado y la tarjeta del inicio. El inicio relee «qué te falta» al volver a la app, como mucho una vez por minuto. Dos papeles de camión salen con su nombre en el perfil (salía la clave).

## Por qué

La parte del servidor ya sirve para la app instalada, pero con límites: en tres ruedas, scooter o segundo carro cuesta un toque más, el aviso solo llega hasta el inicio y a quien ya trabaja le dice «Te falta 1 paso para empezar».

## Riesgo y consecuencias

Toca `Inicio.tsx`: qué pasa al tocar un aviso `papeles_vehiculo` y una vista nueva. No cambia la conexión, la ubicación, las ofertas, el mapa ni ningún cobro. Con el servidor de antes no cambia nada: sin el campo `pedido` la pantalla no se abre. Suma una lectura al volver a la app, con tope de una por minuto.

## Cómo se vuelve atrás

Revertir el commit y compilar Driver. La parte del servidor sigue funcionando sola con la app vieja.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
