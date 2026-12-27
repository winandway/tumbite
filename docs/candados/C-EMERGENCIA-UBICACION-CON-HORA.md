## C-EMERGENCIA-UBICACION-CON-HORA — la ubicación de una emergencia siempre dice de cuándo es, y si falta la del pasajero va la del conductor dicha como tal (26 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompía:** el aviso de emergencia (SMS, correo y aviso al celular del equipo y del responsable) llevaba un punto en el mapa sin decir de cuándo era. Driver manda la última posición que recuerda el teléfono, de cualquier edad: podía ser de hace horas. El botón del viaje en Driver no manda ninguna, y de 5 emergencias de pasajeros medidas en producción por Gerencia, 4 llegaron sin ubicación, aunque Divoox tenía la del conductor de ese viaje.
- **Causa real:** el servidor guardaba y repetía lo que llegaba, sin su hora, y nunca miraba `repartidores.lat/lng/ubicacion_en`.
- **Qué se hizo:**
  - `apps/servidor/src/ubicacionPanico.ts`: elige la ubicación de mejor hora y la escribe SIEMPRE de quién es y de cuándo («ubicación del conductor, hace 12 min, no es reciente», «hora desconocida»). Pasajero sin ubicación: «ubicación del conductor, hace 1 min, la del pasajero no llegó»; no se guarda como suya (`emergencias_viaje.lat` queda vacío). Si hay duda (la app vieja no manda la hora), el aviso trae las dos.
  - El SMS al equipo (`smsEquipo`) lleva también su versión corta (`panicoCorto`): sin ella, con un +58 la compuerta borraba lo que va detrás del enlace y la ubicación del conductor parecía la del pasajero. En los textos largos, de quién es y de cuándo va ANTES del enlace.
  - Buscar la ubicación guardada va aparte, con tope de 800 ms: si falla o se cuelga, el aviso sale igual. La hora se anota después de guardar la alerta.
  - «¿Todo bien?» → «ayuda» (`seguridadViaje.ts`) pasa por el mismo aviso.
  - El botón del viaje de Driver manda la petición SIN cuerpo y el servidor la rechazaba con un 400 que la app callaba: marcaba el 911 y el equipo no se enteraba. Ahora `leerEmergencia` acepta un cuerpo vacío o ilegible, y un dato mal formado se ignora: nunca devuelve error a quien pide ayuda.
  - `apps/servidor/src/panicoUbicacionNueva.ts` y las rutas `POST …/emergencia/:panico/ubicacion` (viaje del pasajero, viaje del conductor y repartidor): la lectura fresca que llega después actualiza la MISMA alerta. Quien recibió el primer aviso con una vieja, sin hora o sin ninguna recibe una sola vez «ubicación nueva de la misma alerta».
  - Las repeticiones «sin atender» (`insistirPanicos`) vuelven a calcular la antigüedad en ese momento.
  - La app manda `edadS` (segundos que tiene la lectura, contados con el reloj del teléfono). Las de antes no lo mandan y siguen igual.
- **Migración:** `ubicacion_en TEXT` en `emergencias_viaje` y en `incidentes_repartidor`, por COLUMNAS (`esquema.ts`) y en `schema.sql`.
- **Cómo comprobar:** `npx vitest run --project servidor apps/servidor/src/emergenciaUbicacion.test.ts apps/servidor/src/smsVenezuelaTextos.test.ts`. Rojo visto en la nube con el código de antes (rama `prueba-rojo-emergencia-26dic`).
- **Qué NO tocar:**
  - Ninguna ubicación de una emergencia sale sin su antigüedad, y la del conductor nunca se presenta como la del pasajero.
  - Una ubicación vieja no se descarta: se dice que es vieja.
  - La actualización nunca crea otra alerta ni suma un toque.
  - El SMS de Venezuela cabe en 160 caracteres con los datos más largos (`cortoPanico`), y todo SMS de emergencia al equipo o al responsable pasa su versión corta.
