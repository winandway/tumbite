# Autorización: despacho · el reparto sin esperas

Módulo: despacho
Tipo: normal
Autor: sesión «Documentos pedidos y reparto», rama fase-reparto-radio-y-vencidas-28dic
Ordenó: Gerencia (28 dic 2026)
Cita: «ORDEN DEL PAQUETE: 2 (vencida), 3 (error por viaje), 5 (cierre con oferta viva), 6 (motivos y guardar cada intento) y la cotización que cuenta a quien pide»
Commit: b8289c660a64cfdefc5b2d55efbbd90b16fe7da4

## Qué se cambia

Servidor, todos los países (candado C-REPARTO-SIN-ESPERAS). Sin tablas nuevas y sin dinero.

1. La oferta vencida pasa al siguiente cuando pregunta cualquier Driver de la ciudad, y el reloj espera a las que vencen dentro de su margen.
2. Un viaje que falla no corta la vuelta de los demás; queda escrito y la tarea del reloj sigue en rojo.
3. El cierre a los diez minutos respeta la oferta viva.
4. El motivo de «sin oferta» separa por qué no sirvió cada conductor cercano, y la oferta que vuelve al mismo conductor deja la anterior en el rastro del viaje.
5. Los filtros de los candidatos van por tandas, y a quien no se le pudo guardar la oferta le toca después de los demás.
6. Quien pide y también conduce no cuenta como su propio conductor al cotizar ni en «Avísame», y no recibe «mucha demanda» por su propio viaje.
7. Para la racha que desconecta a un conductor no cuenta la oferta que no se le avisó por un fallo nuestro ni la de un viaje que le quedaba más lejos que el tope normal de ese viaje (decisión de Gerencia).

Ampliar el radio en la misma vuelta NO entra: Gerencia lo sacó del paquete para medir primero.

## Por qué

Había viajes que esperaban de más, o se cerraban sin oferta, con conductores conectados. Gerencia lo midió en producción y tiene las cifras (el repositorio es público).

## Riesgo y consecuencias

Es el camino por el que pasan todos los viajes. Suben un poco las lecturas y las escrituras: la pregunta de Driver mira una condición más, sin candidatos hay una consulta de motivos por minuto y viaje, y cada oferta lleva una sentencia más que solo escribe cuando se repite a un mismo conductor. Gerencia pidió medir las lecturas antes y después. La pasada del reloj depende de que la plataforma respete el trabajo después de responder: no está medido en producción. Un viaje con una oferta viva vive unos segundos más allá de los diez minutos.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos minutos). No hay datos que deshacer.

## Respuesta del dueño

Contesta: jefe de operaciones (dueño del módulo), 28 dic 2026
Qué gana: la oferta vencida pasa antes y un viaje que falla deja de frenar a los demás.
Qué puede romper: en ciudades con muchos conductores libres el reparto podía fallar entero para un viaje (las consultas llevaban un valor por conductor): se corrigió en este mismo cambio, con tandas y su prueba. Varias preguntas que coinciden en el mismo instante pueden mover más de una vuelta; la inserción impide la oferta doble.
¿Puede esperar a la 1.0?: No. Es una emergencia del reparto. Puso como condición corregir antes lo de las consultas grandes; quedó corregido.
