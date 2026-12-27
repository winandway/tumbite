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

Contesta: tiendas-lanzamientos, dueño de app-driver (26 dic 2026). APROBADO por lectura en a82929f3c17, después de devolverlo dos veces: el aviso tocado no tapa un viaje, un pedido, una ruta ni una oferta, sí abre la foto a quien está conectado y libre, y en pausa la barra de activación abre lo pedido.
Qué gana: lo que el equipo pide otra vez del vehículo o del seguro se manda en una sola pantalla, con su motivo y en cualquier vehículo, incluidos los de tres ruedas, el scooter y el segundo carro. A quien ya trabaja no se le dice que le faltan pasos para empezar.
Qué puede romper: toca el inicio de Driver. El toque del aviso puede llevar al inicio desde otra pantalla sin trabajo en curso, y conectado y esperando la tarjeta queda dentro de la hoja plegada. No cambia conexión, ubicación, ofertas, mapa ni cobros. Sin el campo «pedido» del servidor, la pantalla no se abre. Falta probarlo en un teléfono.
¿Puede esperar a la 1.0?: No. Es el arreglo de un fallo real que Richard ordenó. La parte del servidor ya sirve con la app instalada; la de Driver sale en la próxima versión de la tienda, con el APTO del auditor de tiendas.

## Firma de Gerencia

APROBADO que el aviso y la tarjeta de lo pedido otra vez abran directo esa foto. Commit 34f42edbc3a5e4ac444c6d4f805deef603b373eb. Lo aprueba Gerencia (sesión de control) el 26 dic 2026, con base en: orden de Richard del 26 dic; lectura del cambio completo de la app; capturas revisadas; aprobación del dueño de Driver. En el servidor solo cambia la copia de la guía. Falta probarlo en un teléfono.

Transcrita literal por la sesión del cambio, por encargo de Gerencia. Condiciones: verificación en verde sobre la punta que entre; antes de la tienda, ver en emulador o teléfono el aviso con la app cerrada y abierta, la foto hasta «Recibido», una oferta que entra encima de esta pantalla y el aviso tocado durante un viaje (no abre nada); y el APTO del auditor de tiendas en la compilación única de Driver.
