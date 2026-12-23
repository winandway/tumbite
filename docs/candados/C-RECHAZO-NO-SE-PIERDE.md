## C-RECHAZO-NO-SE-PIERDE · si el servidor no acepta un paso guardado sin conexión, el conductor siempre se entera (23 dic 2026, dictamen del dueño de app-driver, Gerencia) — todos los países · Driver

- **Qué se rompió:** visto leyendo el código, no por un reporte. El servidor rechazaba un paso guardado y el conductor no lo sabía. Quedaba «Viaje terminado» en verde de un viaje que seguía abierto.
- **Causa real:**
  - `vaciarFilaDesdeFondo` devolvía solo cuántos pasos salieron y tiraba el rechazo: el paso ya no estaba en la fila y nadie lo decía.
  - `enviarPasosGuardados` guardaba solo el primer rechazo: con dos viajes, el segundo se borraba sin aviso.
  - El aviso se daba por leído al abrirse, vivía en memoria y un paso nuevo lo borraba.
  - Un rechazo que llegaba por la fila no soltaba el cierre pintado sin conexión.
- **Qué se hizo:**
  - `devueltos` es una lista: uno por cada viaje rechazado.
  - Se anotan en el teléfono (`anotarDevueltos`, `apps/repartidor/src/viajes/pasosSinSenal.ts`) ANTES de sacar el paso de la fila, y se quedan hasta que el conductor cierra el aviso. Si hay varios, salen uno detrás del otro.
  - `cierreTrasRechazo` (`viajes/cierreViaje.ts`) suelta el «Viaje terminado» de ESE viaje si se pintó sin conexión.
  - Un rechazo directo con la pantalla del viaje ya cerrada va al mismo aviso (`rechazadoSinPantalla`, `ViajeActivo.tsx`).
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/repartidor/src/viajes/rechazoNoSePierde.test.ts`, `cierreViaje.test.ts`, `llegadaNoQuedaOcupada.test.ts` y `packages/compartido/src/viajeSinSenal.test.ts` con `-t C-RECHAZO-NO-SE-PIERDE`. Falta verlo en un teléfono con la app detrás.
- **Qué NO tocar:**
  - No sacar el paso de la fila antes de anotar su rechazo.
  - No dar el aviso por leído al abrirlo: en Android un segundo `Alert` cierra el que está puesto.
  - El cierre que el servidor ya confirmó no se quita por un paso viejo.
