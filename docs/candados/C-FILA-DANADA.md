## C-FILA-DANADA · Un dato guardado que no se puede leer no impide terminar el viaje (30 dic 2026) — todos los países · Driver (Android, iPhone y web) · necesita app nueva de Driver

- **Qué se rompió:** si la fila de pasos o el respaldo de cierres del teléfono quedaba ilegible (el teléfono se apagó a mitad de una escritura), leerlos fallaba siempre. «Terminar» quedaba «en la fila» y no salía nunca, aun con señal.
- **Causa:** `cargar()` leía el JSON sin atrapar el fallo, y `pasoConRespaldo` no mandaba «terminar» si no podía leer la fila.
- **Qué se hizo:** en `apps/repartidor/src/viajes/pasosSinSenal.ts`, `listaGuardada` se queda con lo que sí se entiende. Antes de escribir encima, el dato dañado se copia entero a una llave nueva con `.danado.` y la hora. Si no se puede copiar, no se escribe encima. Se cuenta una vez al servidor (`/datos/app/error`, pantalla `pasos-guardados`) con la llave y el tamaño, nunca el contenido.
- **Si leer falla siempre:** «terminar» sale igual con su clave; lo guardado no se pisa. Un rechazo del cobro queda en la sesión y se copia cuando el teléfono vuelva a leer.
- **Sin envío doble:** un cierre ya decidido por el servidor no se repite, y cada paso lleva la misma clave. Si se perdió lo guardado y el conductor vuelve a deslizar, el servidor contesta lo mismo sin cobrar otra vez.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes/rechazoNoSePierde.test.ts -t C-FILA-DANADA`. Visto en ROJO con cada llave rota, con una lista que no es lista, con un dato malo entre buenos, sin poder apartar, con la lectura que siempre falla y con el rechazo encima.
- **Qué NO tocar:** no volver a exigir la lectura de la fila para mandar «terminar», no borrar las copias `.danado.` y no escribir la fila sin haberla leído.
- **Sin comprobar:** en un teléfono real.
