## C-OFERTA-SOBRE-PERDIDA · La oferta sale y suena encima de «El pasajero canceló la carrera» (28 dic 2026) — todos los países · Driver: viajes, envíos y comida · necesita app nueva

- **Qué se rompió (medido en el emulador):** con esa pantalla puesta, que promete «Quedas libre para recibir otras ofertas», dos ofertas vencieron sin hoja, sin tono y sin aviso. La tercera apareció al tocar «Entendido». Las vencidas cuentan para desconectar al conductor.
- **Causa real (leída en el código):** `Inicio.tsx` devolvía la pantalla antes de pintar las hojas de oferta, y el sonido vive en la hoja.
- **Qué se hizo:**
  - `ViajePerdidoConOfertas` pinta la pantalla y, encima, las hojas de oferta. Al rechazar o vencer, la pantalla sigue ahí.
  - Si acepta la nueva sin haber leído, la pantalla no tapa ese viaje (su «No vayas» parecería del nuevo) y vuelve al terminarlo. Antes, la lectura del viaje nuevo la borraba (`viajePerdidoLogica.ts`).
  - Solo «Entendido» la da por leída. Lo guardado vive en memoria: si la app se cierra, depende de que el servidor todavía lo mande.
- **La duda del Aceptar (leído en el código):** tras una cancelación reciente, cada lectura borraba el «no sabemos si quedó contigo» de la oferta nueva. Ahora solo lo quita la cancelación de ese mismo viaje.
- **El aviso de IA:** tenía el mismo fallo (`return` sin las hojas). Ahora la oferta sale y suena encima y el aviso sigue debajo. No cambian su texto, cuándo sale ni lo que guarda. Prueba: `ofertaEnCualquierPantalla.test.ts`.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/viajes/ofertaSobrePerdida.test.ts`. Visto en ROJO quitando cinco piezas, una por una. En el emulador: cancelar como pasajero, no tocar «Entendido» y mandar otra oferta: debe verse y sonar; al vencer, sigue la pantalla.
- **SIN MEDIR** en emulador ni teléfono con este arreglo.
- **Qué NO tocar:** ninguna pantalla que salga con el conductor libre se devuelve sin `hojasVisibles`; no volver a borrar el viaje perdido sin leer.
