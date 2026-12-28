## C-CONECTADO-DE-VERDAD · «Conectado» solo si el servidor está recibiendo su ubicación (28 dic 2026) — todos los países · Driver (Android, iPhone y web) · necesita app nueva de Driver

- **Qué se rompió:** esperando viajes con la hoja recogida, Driver decía «Conectado» aunque el servidor llevara rato sin recibir la ubicación. A los tres minutos el servidor deja de contarlo para darle viajes: el conductor esperaba sin saberlo y sin nada que tocar.
- **Causa real:** el aviso del servicio de ubicación (C-SERVICIO-NO-TUMBA) solo se pinta con la hoja abierta, y mira lo que contestó Android, no lo que recibió el servidor.
- **Qué se hizo:**
  - `piezas/sinUbicacionLogica.ts`: manda la hora del último envío que el servidor ACEPTÓ (la que ya guarda `ubicacionFondo.ts`). Tener el permiso no alcanza para decir «Conectado». Sale a los tres minutos: el latido es de dos. Al volver a la app se dan 30 segundos, porque la posición sale sola.
  - `piezas/AvisoSinUbicacion.tsx`: UNA franja con UN botón, en la hoja recogida y en la abierta. El título pasa de «Conectado» a «Sin ubicación». «Arreglar» revisa el permiso y la ubicación del teléfono, vuelve a armar el servicio, manda lo guardado y la posición de ahora. Solo se da por arreglado si el servidor la aceptó.
  - Si no pudo, lo dice y muestra un solo paso: permiso, ubicación apagada, salir a un lugar abierto, internet o abrir Driver de nuevo. Al volver de los ajustes se arregla solo, sin otro toque.
  - Con la franja a la vista no se pinta además el aviso del servicio.
- **Repaso del revisor (28 dic 2026):** los tres minutos cuentan desde lo más reciente entre el último envío aceptado y el comienzo de esta espera. Un envío viejo, de antes de esperar, hacía salir la franja a los 30 segundos.
- **Enseguida cuando se ve en el teléfono (28 dic 2026, Gerencia):** el GPS apagado, el permiso quitado y la ubicación aproximada ya no esperan los tres minutos. `useSinUbicacion` mira el teléfono al empezar a esperar, al volver a la app, al cerrar la cortina de Android y cada diez segundos, con la misma regla que la revisión del servicio (`revisarUbicacion`, C-SERVICIO-REVIVE). Es la misma franja con el mismo «Arreglar», que ahora también pide la ubicación precisa. En la web no se mira: ahí el permiso es del navegador. Un paso viejo no se queda a la vista si la causa ya cambió. Visto en ROJO de siete formas.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/piezas/sinUbicacion.test.ts`. Visto en ROJO quitando la franja de la hoja recogida, bajando el umbral a dos minutos, dando por bueno un envío sin respuesta y quitando la espera al volver.
- **Sin medir:** en teléfono ni en emulador. Falta verla con el permiso quitado, la ubicación apagada y sin internet.
- **Qué NO tocar:**
  - El umbral nunca baja de lo que dura el latido más lo que tarda el GPS: parpadearía.
  - No se da por arreglado porque el envío salió: solo cuando cambió la hora del último aceptado.
  - La llave `divoox.rastreo-ultimo-exito` es la misma en los dos archivos; la prueba lo comprueba.
