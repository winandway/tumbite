## C-RECOGER-MAPA (29 oct 2026) — todos los países

- **Qué es (como el «Pickup» de Uber Eats):** en Comida, arriba, «Entrega | Recoger». En Recoger: mapa con los locales abiertos (`apps/cliente/src/comida/MapaLocales.tsx` nativo y `.web.tsx` con Leaflet), lo más cerca primero y «Listo en X min» (tiempo de preparación). Al elegir un local, `marcarRecoger(true)` del carrito y el carrito arranca en «Recojo en el local» (una vez; luego se apaga).
- **No tocar:** el modo de la lista es estado propio de la pantalla; el carrito solo recibe la intención al elegir el local (si se apagara desde el carrito, la lista cambiaría sola al volver).
- **Prueba:** `e2e/recorrido/recoger.spec.ts` (restaurantes simulados; solo en esta computadora).
