## C-DISTANCIA-UN-FORMATO · la distancia con el mismo separador en toda la pantalla del viaje (23 dic 2026, prueba en el emulador de Gerencia) — todos los países · Driver

- **Qué se rompió:** en la misma pantalla de viaje salía «0,2 mi» arriba (el letrero de manejo) y «0.0 mi» en la oferta.
- **Causa real:** el letrero de manejo (`textoDistanciaNav`, `apps/repartidor/src/viajes/navegacionLogica.ts`) cambiaba el punto por coma en español. La oferta, el resto de la app (`textoDistancia` de compartido), los mensajes del servidor, el panel y los dólares usan el punto.
- **Qué se hizo:** el letrero escribe la distancia con punto en los dos idiomas, igual que todo lo demás. Se eligió el punto porque es el formato que ya usa todo el producto; pasar a coma habría dejado mezclados el servidor, el panel y las pantallas de Astra.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/repartidor/src/viajes/distanciaUnFormato.test.ts` y el bloque C-VIAJE-MAPA-COMPLETO de `navegacionLogica.test.ts`.
- **Qué NO tocar:** ninguna distancia vuelve a cambiar el punto por coma según el idioma. Quedan dos distancias escritas a mano en `apps/repartidor/src/Inicio.tsx` (pedido de comida en curso), también con punto; cuando se toque ese archivo, que usen `textoDistanciaCorta`.
