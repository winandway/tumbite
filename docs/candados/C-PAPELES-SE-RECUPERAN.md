## C-PAPELES-SE-RECUPERAN · «No pudimos cargar tus papeles» se quita solo al volver la señal (23 dic 2026, Gerencia, T3 de la prueba del tren f3558841f0) — todos los países · Driver

- **Qué se rompió:** con la señal ya de vuelta, la tarjeta «No pudimos cargar tus papeles» seguía arriba y empujaba «Desliza para conectarte» hacia abajo (captura a7). Solo se iba tocando «Reintentar».
- **Causa real:** `usePapeles` leía una vez al montarse y no volvía a leer. No había sondeo ni nada que despertara al volver la red o la app.
- **Qué se hizo:**
  - Con el error a la vista, `usePapeles` relee sola con `crearSondeo`: a los 5 s, luego cada vez más espaciado, hasta 1 min.
  - Lee ya al volver la red (`avisarRed`) y al volver la app (`reanudarSondeos`).
  - Una lectura a la vez: «Reintentar», la relectura sola y la vuelta de la app comparten la que ya va en camino.
  - Si ya había papeles leídos, una relectura fallida los conserva y no pone el error.
  - Al leerlos, deja de releer.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/repartidor/src/papeles/papelesSeRecuperan.test.ts`.
- **Dónde va la tarjeta:** el lugar lo decide `Inicio.tsx`, alrededor de la línea 5358, `papeles.error && !papeles.v ? <PapelesSinCargar …>`, en el bloque de arriba del deslizador. Es de Astra y no se tocó. Si se quiere que nunca empuje el deslizador, se mueve debajo de él en esa línea.
- **Qué NO tocar:**
  - No volver a una sola lectura sin relectura.
  - No borrar `v` cuando una relectura falla.
  - No sacar `enCamino`: con él nunca hay dos lecturas a la vez.
