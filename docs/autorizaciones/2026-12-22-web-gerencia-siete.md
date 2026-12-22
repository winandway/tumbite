# Divoox · web · 22 dic 2026

Módulo: web
Tipo: normal
Autor: Equipo de integración de tarifas
Ordenó: Richard
Cita: «Haz push de Camila, Valencia y las tarifas especiales sin activar aumentos.»
Commit: b3b7fcb824738867df3b44433d0df1a9e6cb9689

## Qué se cambia

Alinear la simulación del panel y las explicaciones del precio con la cotización del servidor. Conservar la separación de Fleet Partner.

## Por qué

El pasajero debe saber cuándo se compara el precio habitual y cuándo se necesita cotizar de nuevo. La interfaz debe respetar ambas habilitaciones.

## Riesgo y consecuencias

Mostrar un precio contradictorio o permitir programar sin habilitación. Ambas modalidades nacen apagadas. Calidad verificó 124 casos locales y la creación idempotente de las dos tablas vacías. Los circuitos de dinero siguen sin prueba real. No autoriza activar recargos.

## Cómo se vuelve atrás

Ante una regresión, restaurar por la compuerta de publicación el código previo 6c66507b45 y comprobar salud y permisos. Conservar ambas tablas y los datos. Mantener apagados los incrementos durante toda la recuperación. Requiere un ciclo de publicación.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Alinear la simulación del panel y las explicaciones del precio con la cotización del servidor. Conservar la separación de Fleet Partner.
Qué puede romper: Mostrar un precio contradictorio o permitir programar sin habilitación. Ambas modalidades nacen apagadas.
¿Puede esperar a la 1.0?: No, el texto y la interfaz deben coincidir con el servidor al entregar las correcciones.
