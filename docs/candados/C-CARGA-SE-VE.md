## C-CARGA-SE-VE · pick-up, van y camiones a la vista al pedir Moto o Carro (7 dic 2026, orden de Richard) — todos los países · Divoox, servidor y Docs

- **Qué pedía Richard:** los camiones llegan después, pero tiene que verse que ese servicio viene.
- **Qué se hizo:** fila «Carga y mudanzas» debajo del tipo de viaje (`apps/cliente/src/viajes/CargaYMudanzas.tsx`), con cinco vehículos sin precio. Tocar uno abre la misma hoja de lo cerrado en la zona, con «Avísame cuando llegue»; el servidor acepta las cinco claves `carga_*` en `SERVICIOS_AVISAME`. Mirar la fila no escribe nada. En Envíos no sale. Guía pública `cargo-and-moving` (sin foto de la hoja: su titular no va en Docs).
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/cliente/src/viajes/cargaVehiculos.test.ts`.
- **Qué NO tocar:** sin Carga abierta en la ciudad la fila sigue abriendo la hoja de aviso; con Carga abierta pide de verdad (ver C-CARGA, 8 dic 2026).
