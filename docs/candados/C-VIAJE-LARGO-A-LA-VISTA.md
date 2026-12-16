## C-VIAJE-LARGO-A-LA-VISTA · La oferta avisa en grande un viaje largo y a dónde va (25 nov 2026) — todos los países · app Driver

- **Por qué:** con C-DESTINO-EN-EL-PAIS el destino puede estar en cualquier punto del país (Tucaní a Caja Seca o a Caracas). El conductor tiene que verlo antes de aceptar.
- **Qué se hizo:** `apps/repartidor/src/viajes/viajeLargo.ts` (`avisoViajeLargo`, desde 20 km) y la oferta (`OfertaViaje.tsx`) pintan, justo debajo de lo que gana, «Viaje largo: 45 km» y «Hasta: <destino>» (en inglés, en millas). Borde fino, sin franjas de color.
- **Cómo se comprueba:** `apps/repartidor/src/viajes/viajeLargo.test.ts`, en ROJO antes del cambio. Llega con la próxima compilación de Driver.
