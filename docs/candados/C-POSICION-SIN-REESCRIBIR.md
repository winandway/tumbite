## C-POSICION-SIN-REESCRIBIR: la posición del repartidor no reescribe la base en cada lectura (9 nov 2026, parte de consumo de YaDominios) — todos los países

- **Qué se rompió:** el 8 nov la base de pruebas escribió 10.480 filas solo con `UPDATE repartidores SET lat, lng, zona_id, area_id, geohash…`, con el reloj de pruebas ya en pausa.
- **Causa real:** la app del repartidor en el navegador ignora el «cada 10 s / 30 m» del GPS (`watchPositionAsync` en web dispara con cada lectura) y además, en camino, manda cada 5 s. La ruta `/datos/repartidor/ubicacion` reescribía la ficha siempre, y cada UPDATE pesa unas cinco filas por los índices de `repartidores`. Dos teléfonos con la misma cuenta durante la prueba de las tres apps lo multiplicaron.
- **Arreglo:** `hayQueReescribirPosicion` en `rutas/operacion.ts`: solo se escribe si se movió 25 m o más, o si la última posición tiene 60 s o más. Las muestras recientes y los hitos siguen igual. Todos los umbrales de «sin señal» (Manager 10 min, operaciones 5 min, despacho 10 min) son de minutos, así que el refresco de 60 s no los toca.
- **Prueba:** `apps/servidor/src/posicionSinReescribir.test.ts`, comprobada en rojo devolviendo siempre «escribir».
- **No tocar:** no bajar el freno a cero ni quitarlo «para tener la posición más fresca»: el mapa del cliente ya lee cada pocos segundos y 25 m es menos de una cuadra.
