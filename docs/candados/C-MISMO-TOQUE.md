## C-MISMO-TOQUE — los reintentos de una emergencia del viaje son un solo toque (27 dic 2026, orden de Gerencia) — todos los países · servidor

- **Qué estaba mal (leído en el código y visto en rojo en la prueba, sin medir en la calle):** las apps de C-EMERGENCIA-LLAMA-PRIMERO repiten el aviso hasta tres veces con la misma `idempotency-key`. La emergencia del viaje no la leía: cada intento contaba como otro toque. Sin nada en curso, el reintento avisaba a todos antes de los 5 minutos, y después de «Fue sin querer» pedía ayuda solo.
- **Qué se hizo** (`emergenciaDeViaje` en `apps/servidor/src/rutas/viajesPasajero.ts`): el número del caso sale de la persona, el viaje y la clave (`idDelToque`, la misma pieza del repartidor). Un segundo toque que se suma a un caso abierto deja su marca en `flex_avisos` (`panico_toque:<clave>`), en la misma tanda que la suma. Sin columnas ni tablas nuevas.
  - Cubre las cuatro puertas: el pasajero, el conductor en su viaje, el enlace del viaje compartido y «Necesito ayuda» de «¿Todo bien?».
  - El reintento devuelve el mismo caso, no suma, no manda otra tanda y completa lo que no conste. Si el equipo ya cerró el caso, no lo abre ni crea otro.
  - Un toque nuevo lleva otra clave y cuenta como siempre.
  - El conductor sin viaje (`emergenciaDeRepartidor` en `apps/servidor/src/rutas/seguridadRepartidor.ts`) usa el mismo vencimiento con la misma pieza (`toqueConClave`).
  - La clave vale 15 minutos desde ese toque (`MISMO_TOQUE_MIN` en `apps/servidor/src/panicoCaso.ts`). Si una app la repitiera más tarde, es un toque nuevo y avisa, también con el caso cerrado o con «Fue sin querer». Los reintentos salen en segundos; el margen es para un teléfono dormido detrás del marcador.
  - Sin clave (las apps de antes) o con una rara, todo igual que antes. Si buscar o marcar la clave falla o se cuelga, la emergencia entra, y ante la duda se cuenta y se avisa.
- **Límite, conductor sin viaje:** el reintento de un SEGUNDO toque que se sumó a su caso abierto todavía suma otro; nunca calla.
- **Límite:** la página web del viaje compartido no manda la clave todavía (módulo congelado «web»): ahí cada envío sigue siendo un toque.
- **Cómo comprobar:** `apps/servidor/src/mismoToque.test.ts`.
- **Qué NO tocar:** no rechazar nunca una emergencia por su clave; no separar la suma del toque de su marca; no tratar como reintento un envío sin clave; no quitar el vencimiento de la clave.
