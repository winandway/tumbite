## C-CAMARA-SIN-CAMARA — un aparato sin cámara lo dice en palabras y deja los archivos (18 nov 2026) — todos los países

- **Qué pasó:** en un iPhone sin cámara disponible, «Tomar foto» fallaba al abrir la cámara y el error salía crudo (en inglés) o cerraba la pantalla.
- **Causa real:** `tomarConCamara` (la pieza única de foto de las apps, `packages/movil/src/camaraLogica.ts`) dejaba escapar la excepción de `pedirPermiso` y de `tomar`.
- **Cómo quedó:** las dos llamadas van protegidas y lanzan el texto `sinCamara` («Este aparato no tiene una cámara disponible. Sube la foto desde tus archivos.», en los dos idiomas). Cada pantalla que usa la pieza ya muestra ese texto y deja «Subir desde archivos». El botón «Adjuntar captura» del chat de Camila pasa por esta misma pieza (`fotoConOrigen`).
- **Candado:** `apps/servidor/src/camaraApps.test.ts`, prueba C-CAMARA-SIN-CAMARA (vista en rojo el 18 nov quitando la protección de `tomar`).
- **Qué NO tocar:** no llamar a `launchCameraAsync` fuera de la pieza; toda pantalla que la use debe atrapar el error y mostrarlo.
