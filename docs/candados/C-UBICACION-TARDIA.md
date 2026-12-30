## C-UBICACION-TARDIA · la ubicación que llega tarde se guarda con su hora verdadera (30 dic 2026, emergencia declarada por Richard) — todos los países · servidor

- **Qué se rompió:** conductores conectados, con internet y con el teléfono leyendo su ubicación, quedaban «sin señal», bajaban en el reparto y a las dos horas el servidor los desconectaba.
- **Causa:** con la app detrás, Android puede entregar una lectura minutos después. El servidor contestaba «ok», pero botaba toda lectura de más de 90 segundos. En la bitácora del 29 dic hay cientos de cortes con lecturas y sin ningún fallo anotado; ese descarte no deja constancia, así que no se sabe cuántos explica.
- **Qué se hizo:** si el conductor está conectado y LIBRE, la lectura de hasta 20 minutos (lo más viejo que acepta el reparto, `RONDAS_UBICACION`) se guarda con la hora en que se leyó, nunca con la de ahora (`guardarTardia`, `apps/servidor/src/rutas/operacion.ts`). La respuesta sigue diciendo `lecturaVieja`, para que la app vuelva a intentar enseguida. Mismo piso de escrituras del conductor libre.
- **Cómo comprobar (vista en ROJO sin el arreglo, 3 de 8):** `npx vitest run apps/servidor/src/ubicacionTardia.test.ts`
- **Límite:** no ayuda a quien no tiene internet ni a quien Android le cerró la app.
- **Qué NO tocar:** no guardar una lectura vieja con la hora de ahora; no aplicarlo con trabajo en curso (el cliente vería un punto atrasado como actual); no dejar que una lectura haga retroceder la hora guardada.
