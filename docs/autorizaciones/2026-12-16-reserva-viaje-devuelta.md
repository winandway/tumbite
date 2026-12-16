# Autorización: la comisión apartada vuelve sola al conductor (C-RESERVA-VIAJE-DEVUELTA)

Aprobado-por: Gerencia (16 dic 2026, por mensaje entre sesiones)
Commits: 0902572be9 (arreglo, en vivo desde el 16 dic 04:22 UTC) y 5bebc0dfd8 (lectura por fecha, dentro del tope del reloj)
Riesgo: alto (dinero de conductores)
Países: todos · servidor

## Qué se autoriza

Publicar por tren el arreglo de los commits de arriba. Hace cuatro cosas:

1. Los reintentos de cancelar, soltar, buscar otro conductor y «no se presentó» terminan la devolución que el primer intento pudo dejar a medias. Cada devolución es idempotente.
2. Soltar un pedido de comida libera la comisión en el mismo lote.
3. La tarea del reloj `reservas_colgadas` corre cada media hora y devuelve sola lo apartado de un viaje o pedido que ya no es del conductor, cuando lleva más de 10 minutos así.
4. Hay una ruta de soporte para devolver, una por una, lo que quedó colgado antes del arreglo.

## Límites

- La reparación automática solo toca lo apartado desde su primera vuelta en producción. Esa hora queda en `config` con la clave `corte_reservas_colgadas`, y nunca es antes del 16 dic a las 00:00 UTC.
- Lo anterior no se mueve solo. Eso incluye los 0,69 USD del viaje 21065d8a (El Vigía, 15 dic). Se devuelve con `POST /datos/admin/reservas-colgadas/devolver`, una sola vez, después de que Richard escriba su sí en el chat de la sesión que lo hace.
- Nunca se toca la reserva de un viaje terminado o en curso de su mismo conductor: ahí la comisión se cobra.

## Por qué no se invirtió el orden

Si la devolución fuera primero y el cambio de estado fallara (otro paso ganó la carrera), el viaje seguiría sin comisión apartada y Divoox no cobraría al terminar. Un lote único obligaba a reescribir la máquina de estados del viaje. Terminar la devolución en el reintento, más la reparación del reloj, cierra el hueco sin ese riesgo.
