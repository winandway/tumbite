## C-UBICACION-RESPONDE · Tocar «Usar mi ubicación» siempre contesta (30 dic 2026, Gerencia, encontrado al ensayar el video para Apple) — todos los países · app Divoox en iPhone y Android

- **Qué se rompió:** con el permiso de ubicación negado, el botón «Usar mi ubicación actual» de Moto y Carro no hacía ni decía nada. Lo mismo al cambiar la dirección de un pedido de comida.
- **Causa real:** esas dos pantallas tiraban el resultado vacío de `miUbicacion` sin mirar por qué. El mapa del punto exacto sí lo decía.
- **Qué se hizo:** una pieza, `apps/cliente/src/useUbicacionAMano.tsx`: dice «Buscándote…», sin permiso (con «Abrir ajustes» cuando el teléfono ya no deja preguntar) o sin señal, y que la dirección se puede escribir. La web pública ya contestaba.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/cliente/src/ubicacionResponde.test.ts`. A mano: negar la ubicación a Divoox, abrir Carro y tocar el botón de la mira.
- **Qué NO tocar:** ninguna pantalla vuelve a llamar `miUbicacion({ aMano: true })` sin contestar; el barrido de la prueba lo exige.
