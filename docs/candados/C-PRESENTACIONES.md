## C-PRESENTACIONES (29 oct 2026) — todos los países

- **Qué es:** presentaciones en PDF horizontal (1280×720) con capturas ORIGINALES de la app, para clientes y para charlas con restaurantes, en español e inglés.
- **Cómo se rehacen:** `CLAVE_DEMO=… node scripts/presentaciones/capturas.mjs` (capturas del sitio de pruebas: pedido en grupo, punto de venta, pedidos, comanda), `CLAVE_DEMO=… node scripts/presentaciones/capturas-repartidor.mjs` (inicio, turnos, seguridad y calificaciones de la app Driver) y `node scripts/presentaciones/generar.mjs` (arma los ocho PDF: clientes, restaurantes, vendedores y repartidores con las capturas de `docs/capturas/` y los logos oficiales). Salen en `apps/panel/public/docs/presentaciones/` y se publican con la web.
- **En Docs:** sección «courses» (Cursos y presentaciones), la PRIMERA de la lista, con una guía por presentación y «presentations» con las cuatro; el campo `descargas` lo dibuja `Docs.tsx`. En el inicio de Docs va arriba, en el bloque oscuro de cursos.
- **Regla:** cada vez que cambie una de esas pantallas, se rehacen las capturas y los PDF en el mismo trabajo.
