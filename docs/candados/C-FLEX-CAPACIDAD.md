## C-FLEX-CAPACIDAD · Aviso ANTES de asignar si no cabe; lo desconocido no se inventa

- Qué: `flex_capacidad_vehiculo` (aparte de `vehiculos` de Comida), `evaluarCapacidad` (compartido) y `comprobarCapacidad` en `asignar`/`ofrecer`: `409 capacidad` salvo `confirmarCapacidad`. Sin capacidad o sin medidas: «desconocida».
- Candado: `flexFase3.test.ts` («avisa antes de asignar…»), comprobado en rojo quitando la comprobación. Visto en pantalla el 27 oct 2026: «La ruta no cabe en este vehículo: paquetes 8 de 6».
