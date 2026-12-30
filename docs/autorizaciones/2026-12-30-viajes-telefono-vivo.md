# Autorización: viajes · el teléfono vivo con el GPS clavado sigue recibiendo ofertas

Módulo: viajes
Tipo: emergencia
Autor: sesión «Driver 0.1.245», rama fase-telefono-vivo-30dic
Ordenó: Richard (30 dic 2026)
Cita: «Quiero que declares en estado de emergencia este problema y centrémonos en esto, solo en esto, a solucionarlo a profundidad»
Commit: 90a8cdf7b5194067a1ace21da489106b52d93342

## Qué se cambia

Solo servidor, todos los países (candado C-TELEFONO-VIVO). Una columna nueva sin dinero (`repartidores.contacto_en`). La consulta de candidatos, la de visitantes, la de «conductores cerca» y la de Pago Móvil aceptan, además de la posición reciente, a quien sigue hablando con el servidor aunque su GPS repita una posición atrasada. El reloj no le avisa ni lo desconecta.

## Por qué

El conductor quieto bajo techo tenía la app viva y con internet, y el servidor lo trataba como apagado. Las cifras las tiene Gerencia (el repositorio es público).

## Riesgo y consecuencias

Es la consulta por la que pasan todos los viajes: un error de SQL ahí pararía el reparto. Corrieron en esta máquina las pruebas del reparto, visitantes, esquema, lecturas y reloj, y la nube completa va antes de subir. Un conductor con el GPS clavado puede recibir una oferta con la distancia de su lugar anterior; por eso va siempre después de los de posición fresca.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren. La columna puede quedarse sin uso.

## Respuesta del dueño

Contesta: jefe-operaciones
Qué gana: Conductores conectados que hoy no reciben nada vuelven a recibir viajes sin actualizar la app.
Qué puede romper: El orden y el alcance del reparto de Moto y Carro si la consulta quedara mal.
¿Puede esperar a la 1.0?: No. Es la emergencia declarada por Richard.
