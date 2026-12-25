## C-ENLACE-SECRETO-NO-SALE · Una página que se abre con un código secreto no se mide, no deja referente y no se indexa (25 dic 2026, hallazgo del revisor de calidad) — todos los países · servidor

- **Qué pasaba:** varias páginas se abren con un código secreto en la dirección. Dos de ellas, el pedido compartido en vivo (`/order-status/…`) y la ubicación del repartidor (`/driver-trip/…`), cargaban en producción el guion de medición y el píxel de Meta, que recibe la dirección completa. Además, desde cualquiera de esas páginas, tocar un enlace del menú mandaba la dirección secreta como referente a la portada, que sí se mide.
- **Causa real:** había dos listas a mano (las rutas privadas del servidor y las páginas sin medición) y ninguna cubría todas las páginas con código. La política de referente era la misma para todo el sitio.
- **Qué se hizo:**
  - **Una sola lista**, `RUTAS_CON_ENLACE_SECRETO` en `apps/servidor/src/seguridad.ts`: ticket, viaje compartido, recibo de viaje, entrega, contrato, pedido compartido, ubicación del repartidor, las tres invitaciones personales de Driver y el voto de precios.
  - **Una segunda lista para el código después del «?»**, `PAGINAS_CON_CODIGO_EN_LA_CONSULTA`: cambiar la clave (`/reset-password`), confirmar el correo (`/confirm-email`), entrar al equipo interno (`/team-invite`) y crear la clave del Gerente (`/manager/password`, `/gerente/password`). También cargaban el píxel en producción.
  - **Un código en la consulta de una página pública**, `PARAMETROS_CON_CODIGO`: la invitación personal de un líder abre la web de Driver con `/driver/?invitacion=<código>`. Esa página se mide siempre, menos cuando llega con ese código (`llevaCodigoSecreto`). `?equipo=` y `?conductor=` son códigos públicos.
  - De las dos listas salen tres protecciones: `X-Robots-Tag: noindex` (`RUTAS_PRIVADAS` en `app.ts`), sin guion de medición ni píxel (`SIN_MEDICION` en `medicionMeta.ts`) y `Referrer-Policy: strict-origin` (`cabecerasSeguridad`): hacia cualquier lado solo viaja «https://divoox.com/», nunca la dirección con su código. Se deja el origen, y no «no-referrer», porque la verificación anti-robots de las páginas de clave e invitación necesita saber en qué sitio está.
  - `/join/<código>` NO está en la lista: es el código público de un equipo y se sigue midiendo.
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/seguridad.test.ts apps/servidor/src/medicionMeta.test.ts`. En vivo, la página `/order-status/<código inventado>` no trae `medicion.js` y responde `Referrer-Policy: strict-origin`; igual `/reset-password`. Pruebas vistas en rojo: diez al dejar la política normal, dos con la lista corta y las de las páginas con «?» al quitar la segunda lista.
- **Qué NO tocar:**
  - No volver a listas separadas ni sacar una ruta de la lista.
  - Una página nueva con código secreto en la dirección se agrega a la lista en el mismo trabajo.
  - Las páginas públicas del Gerente (`/manager`, `/gerente`) se siguen midiendo: solo queda fuera su página de crear la clave.
  - No meter `/join/` en la lista: rompería la medición de los anuncios de conductores.
