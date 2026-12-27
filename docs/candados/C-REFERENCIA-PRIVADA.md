## C-REFERENCIA-PRIVADA · la referencia de la persona se ve al aceptar, nunca antes (27 dic 2026) — todos los países

- **Qué pasaba:** la referencia que alguien escribe para llegar («portón negro», un código) se guarda pegada a la dirección (`direccionConReferencia`). Así salía en la oferta que ven los conductores antes de aceptar, y podía salir en «Populares». En Comida, la oferta llevaba además las indicaciones y el teléfono de quien recibe un regalo.
- **Medido (27 dic, producción, solo lectura):** cero referencias en «Populares» de El Vigía, Valencia, Puerto Ordaz, Maracay y Tucaní. En las ofertas no se contó: se vio leyendo el código.
- **Arreglo:** `sinReferencia` (`packages/compartido/src/puntoExacto.ts`), usada en `nombreSinNumero` y en la lista guardada (`rutas/lugares.ts`), en la oferta de viaje (`rutas/viajes.ts`) y en la de Comida (`rutas/operacion.ts`).
- **Candado:** `rutas/nombreSinNumero.test.ts`, `rutas/diagnosticoMoto.test.ts` y `rutas/comidaVenezuelaCircuito.test.ts` (antes de aceptar no está; después, sí).
- **Límite:** lo que la persona escriba dentro de la misma dirección, sin usar la casilla de referencia, se sigue viendo.
- **NO tocar:** quien ya aceptó tiene que seguir viendo la referencia completa.
