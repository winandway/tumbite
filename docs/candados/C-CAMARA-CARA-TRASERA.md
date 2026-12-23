## C-CAMARA-CARA-TRASERA · si la cámara de adelante no abre, la foto de la cara se toma con la de atrás; un aviso por intento (23 dic 2026, Gerencia) — todos los países · Driver

- **Qué se rompió:** en algunos teléfonos la cámara de adelante no abre en la foto de la cara. El conductor solo tenía «Reintentar» y «Revisar el permiso», y se quedaba sin poder seguir. Además, ese día un teléfono mandó diez avisos de fallo en cinco segundos.
- **Causa real:** `apps/repartidor/src/papeles/CamaraConMarco.tsx` fijaba la cámara de adelante para la cara, sin otra salida. Los avisos de montaje y de disparo no tenían freno: cada error volvía a mandar el aviso al embudo y al reporte de errores.
- **Qué se hizo:** cuando la de adelante no abre o no arranca, aparece «Usar la cámara de atrás» / «Use the back camera». Al tocarlo, la cámara se vuelve a montar con la de atrás y el texto explica cómo tomarse la foto. Nunca se ofrecen archivos ni la galería (C-PAPELES-SOLO-CAMARA). Todo aviso pasa por `avisarUnaVez`: uno por motivo en cada intento, y el permiso una sola vez. La espera de «no arranca» ya no se reinicia en cada dibujo del padre.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/repartidor/src/papeles/camaraTraseraUnAviso.test.ts`.
- **Qué NO tocar:** no llamar `alFallo` ni `avisarFalloApp` fuera de `avisarUnaVez`, y no ofrecer subir archivos.
