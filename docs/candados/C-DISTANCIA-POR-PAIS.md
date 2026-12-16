## C-DISTANCIA-POR-PAIS (31 oct 2026) — EE. UU. y todos los países

- **Qué se veía:** en el iPhone en español, en Michigan, la lista de restaurantes y la oferta del repartidor decían «6.4 km». En EE. UU. el estándar (DoorDash, Uber Eats) es millas en cualquier idioma.
- **Arreglo:** `textoDistancia` / `usaMillas` en `packages/compartido/src/distancia.ts`: la unidad la decide el país del servicio (millas en US y PR, kilómetros en el resto). El servidor manda `pais` con cada restaurante (de la tabla `zonas`) y con cada pedido u oferta del repartidor (del código de la zona). Sin país conocido se mantiene lo de antes (por idioma). Pruebas: `distancia.test.ts`, `catalogo.test.ts`, `operacion.test.ts`.
