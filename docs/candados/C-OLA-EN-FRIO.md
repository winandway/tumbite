## C-OLA-EN-FRIO · lo que es igual para toda la zona se lee una vez para todas las aperturas de Driver (18 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompió:** en la hora de carga con 300 conductores en una base, casi todas las saturaciones caían en los dos primeros minutos: la ola de 300 aperturas en frío. Cada apertura de Driver eran 145 sentencias a la base, y unas 35 no dependían del conductor (configuración, zona, tarifas, servicios, Gerentes de la zona): se repetían iguales 300 veces. Ninguna memoria las ahorraba: la segunda y la tercera apertura costaban lo mismo que la primera.
- **Causa real:** el arranque (`arranqueConductor.ts`) corre cada ruta tal cual sobre una base agrupada. Esa base juntaba en un lote lo pedido en el mismo turno, pero no recordaba nada entre turnos ni entre peticiones. Las rutas pesadas arman su propio `agrupador` encima, y su lote saltaba cualquier memoria.
- **Qué se hizo:** `agrupador(db, { memoria: true })`, usado solo en el arranque:
  - Dentro de la petición, la misma lectura (mismo texto y mismos valores) se lee una vez, aunque la pidan pasos distintos. Cualquier escritura de la petición la olvida.
  - Lo que solo toca tablas de `TABLAS_COMUNES` se guarda `MS_COMUNES` (30 s) por base, para todas las aperturas. Toda escritura del equipo en `/datos/admin` lo olvida al instante (`olvidarLecturasComunes`, en `app.ts`).
  - Un lote de solo lecturas, el de otra base agrupada encima, también pasa por la memoria.
  - Medido con la batería de pruebas: la primera apertura de la zona baja de 145 a 133 sentencias, y las siguientes a 112, unas 23 % menos.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/olaEnFrio.test.ts`. Con `memoria: false` en el arranque, «la segunda apertura de la zona contesta lo mismo con al menos un 15 % menos de sentencias» falla (147 → 145). La misma prueba compara cada respuesta con la de la ruta suelta.
- **Qué NO tocar:**
  - Nunca agregar a `TABLAS_COMUNES` una tabla de la persona, de dinero, de cupos o de despacho: libro, movimientos, campana_cupos, ofertas, operaciones, repartidores, usuarios.
  - Nunca usar `memoria: true` fuera del arranque: lo que cobra o despacha lee siempre la base.
  - Nunca compartir entre peticiones una promesa (C-SIN-PROMESA-COMPARTIDA): entre peticiones se guarda el resultado.
  - Nunca quitar `olvidarLecturasComunes()` del middleware de `/datos/admin`.
