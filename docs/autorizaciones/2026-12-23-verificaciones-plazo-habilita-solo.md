# Autorización para tocar un módulo congelado

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (rama fase-plazo-habilita-solo-24dic)
Ordenó: Gerencia
Cita: «Quien tiene TODO lo que exige la regla completa (sin gracia) para un servicio abierto en su zona y con su vehículo aprobado, no sale del reparto al vencer el plazo.»
Commit:

## Qué se cambia

El servidor escribe la habilitación aprobada de quien ya tiene todos sus papeles aprobados y vigentes y su vehículo aprobado. Lo hace al aprobarse el último papel, cada hora en el reloj y antes de decidir sobre su plazo. El plazo se cierra mirando solo los servicios que su vehículo hace. Toca también el reloj y las rutas de servicios (módulo despacho). No hay cambio de tablas.

## Por qué

Un conductor de Tucaní con todo aprobado salió del reparto el 24 de diciembre a la 01:27 UTC, al vencer su plazo. Hay 137 iguales que vencen entre hoy y el 22 de enero, 91 de ellos en la semana del 11 de enero.

## Riesgo y consecuencias

Si la consulta fallara a favor, alguien quedaría habilitado sin que una persona lo mirara. La vista del reparto y los disparadores de la base siguen exigiendo cada papel en cada viaje, así que una habilitación sola nunca basta. Lo que el equipo rechazó o suspendió no se toca. No mueve dinero.

## Cómo se vuelve atrás

Revertir el commit y publicar. Las habilitaciones escritas llevan su motivo propio («C-PLAZO-HABILITA-SOLO») y se pueden separar de las demás; suspender una desde la ficha se respeta.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
