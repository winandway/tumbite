## C-CUENTA-SIN-SALTO · en Cuenta, las filas no saltan bajo el dedo (26 dic 2026, Gerencia) — todos los países · Driver

- **Qué se rompió:** con una cuenta nueva, en Cuenta, la fila «Mis viajes» se pintaba a la vista y un instante después se plegaba dentro de «Más opciones». Un conductor nuevo que entraba rápido veía la fila saltar y podía tocar otra cosa. Lo halló la sesión del recibo de viaje.
- **Causa real:** la pantalla decidía dónde van las filas con la respuesta de «qué te falta», y mientras esa respuesta no llegaba daba por bueno que el registro estaba completo. Además esa respuesta solo se pedía en el inicio y en «Mis datos», no al entrar a Cuenta.
- **Qué se hizo:**
  - Pieza sin dibujo `filasDeCuenta` (`apps/repartidor/src/piezas/filasDeCuenta.ts`): mientras no se sabe qué le falta, el bloque guarda su lugar sin filas que se puedan tocar; después van plegadas (registro sin terminar) o a la vista.
  - Sin señal nadie se queda sin menú: pasados dos segundos y medio (`ESPERA_FILAS_CUENTA_MS`) las filas salen igual, contando desde que entra a Cuenta, y ya no se pliegan aunque la respuesta llegue después.
  - «Qué te falta» se pide también al entrar a Cuenta.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/repartidor/src/piezas/filasDeCuenta.test.ts`. Con la pantalla vieja falla «la pantalla de Cuenta usa esta pieza».
- **Qué NO tocar:** no volver a pintar las filas antes de tener la respuesta. No quitar la espera con salida: sin ella, un conductor sin señal se queda sin «Mis viajes», «Clientes fijos» ni lo demás.
