## C-ENLACE-SECRETO-NO-SALE · Una página que se abre con un código secreto no se mide, no deja referente y no se indexa (25 dic 2026, hallazgo del revisor de calidad) — todos los países · servidor

- **Qué pasaba:** varias páginas se abren con un código secreto en la dirección. Dos de ellas, el pedido compartido en vivo (`/order-status/…`) y la ubicación del repartidor (`/driver-trip/…`), cargaban en producción el guion de medición y el píxel de Meta, que recibe la dirección completa. Además, desde cualquiera de esas páginas, tocar un enlace del menú mandaba la dirección secreta como referente a la portada, que sí se mide.
- **Causa real:** había dos listas a mano (las rutas privadas del servidor y las páginas sin medición) y ninguna cubría todas las páginas con código. La política de referente era la misma para todo el sitio.
- **Qué se hizo:**
  - **Una sola lista**, `RUTAS_CON_ENLACE_SECRETO` en `apps/servidor/src/seguridad.ts`: ticket, viaje compartido, recibo de viaje, entrega, contrato, pedido compartido, ubicación del repartidor, las tres invitaciones personales de Driver y el voto de precios.
  - De esa lista salen tres protecciones: `X-Robots-Tag: noindex` (`RUTAS_PRIVADAS` en `app.ts`), sin guion de medición ni píxel (`SIN_MEDICION` en `medicionMeta.ts`) y `Referrer-Policy: no-referrer` (`cabecerasSeguridad`).
  - `/join/<código>` NO está en la lista: es el código público de un equipo y se sigue midiendo.
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/seguridad.test.ts apps/servidor/src/medicionMeta.test.ts`. En vivo, la página `/order-status/<código inventado>` no trae `medicion.js` y responde `Referrer-Policy: no-referrer`. Pruebas vistas en rojo: diez al dejar la política normal y dos con la lista corta.
- **Qué NO tocar:**
  - No volver a listas separadas ni sacar una ruta de la lista.
  - Una página nueva con código secreto en la dirección se agrega a la lista en el mismo trabajo.
  - No meter `/join/` en la lista: rompería la medición de los anuncios de conductores.
