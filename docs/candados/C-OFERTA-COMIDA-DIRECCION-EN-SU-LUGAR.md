## C-OFERTA-COMIDA-DIRECCION-EN-SU-LUGAR (16 dic 2026, auditor de tiendas)

- **Qué se rompió:** en la oferta de comida, la dirección del restaurante salía suelta debajo de «Entregar en». Se podía leer como si fuera la dirección de entrega.
- **Qué se hizo:** `RutaDriver` acepta `detalle`, una línea gris debajo del lugar. La oferta de comida (`grandes/Oferta.tsx`) pone ahí la dirección del restaurante, bajo «Recoger en».
- **Cómo comprobar:** `apps/repartidor/src/grandes/ofertaDireccionRestaurante.test.ts`. Se vio en rojo con el código anterior.
- **Qué NO tocar:** no volver a poner la dirección del restaurante después de la ruta.
