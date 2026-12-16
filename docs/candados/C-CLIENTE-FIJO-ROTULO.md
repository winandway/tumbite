## C-CLIENTE-FIJO-ROTULO · La oferta de un cliente fijo dice «Cliente fijo: nombre» (primera carrera real, 24 nov 2026) — todos los países

- **Qué pasaba:** la oferta exclusiva al conductor de confianza no decía de quién era. El aviso decía «Tu cliente de confianza te pidió un viaje» y la pantalla de oferta, una línea pequeña.
- **Servidor (llega a las apps de la tienda):**
  - `turnoDeConfianza` (`apps/servidor/src/operaciones.ts`) titula el aviso con `avisoClienteFijo(idioma, primerNombre(nombre))`: «Cliente fijo: Marta» / «Regular rider: Marta». Sin nombre, «Tu cliente fijo te pidió un viaje».
  - Los datos del aviso llevan `clienteFijo: '1'`. Es una lectura más (el nombre), solo cuando sale el aviso.
  - `GET /datos/conductor/operaciones/ofertas` (`rutas/viajes.ts`) trae `clienteNombre` (primer nombre) SOLO en la oferta exclusiva. A los demás conductores no se les da el nombre.
- **App (necesita app nueva de Driver):** `rotuloClienteFijo` (`apps/repartidor/src/viajes/agendaFijos.ts`) y la hoja de la oferta (`OfertaViaje.tsx`) lo pintan grande (24, negrita) en la parte de arriba, siempre a la vista junto a la cuenta atrás (`testID="oferta-cliente-fijo"`). Prueba: `agendaFijos.test.ts`, bloque del rótulo (2 casos, en ROJO antes).
- **Cómo se comprueba:** `viajesFijos.test.ts` → «el aviso y la oferta dicen «Cliente fijo: nombre» (solo a él)», en ROJO antes del cambio.
- **Qué NO tocar:** no dar el nombre en las ofertas que no son exclusivas; no volver al título genérico.
