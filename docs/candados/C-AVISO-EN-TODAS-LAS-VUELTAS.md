## C-AVISO-EN-TODAS-LAS-VUELTAS · la oferta de viaje suena en el celular en cada una de las tres vueltas (18 dic 2026, Richard por Gerencia, lanzamiento de Valencia) — todos los países · servidor

- **Qué se rompió:** en Valencia, de 18 ofertas medidas, 8 nunca se vieron, con el patrón de teléfonos en segundo plano o con la pantalla apagada: a esos solo los despierta el aviso al celular. Desde la tercera vuelta del mismo conductor no se mandaba aviso (`aviso_estado` vacío) y 11 conductores se desconectaron por tres ofertas vencidas seguidas.
- **Causa real:** `AVISOS_POR_CONDUCTOR` era 2 y cada conductor puede recibir hasta 3 ofertas del mismo viaje (`OFERTAS_POR_CONDUCTOR`).
- **Qué se hizo:** `AVISOS_POR_CONDUCTOR = OFERTAS_POR_CONDUCTOR` en `apps/servidor/src/operaciones.ts`. El tope de tres ofertas por viaje y conductor sigue (C-REOFERTA-TOPE).
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/rutas/reofertaVencida.test.ts`, «C-REOFERTA-TOPE»: tres avisos en las tres ofertas (con la regla vieja salían dos). En producción (solo lectura): `SELECT aviso_estado, COUNT(*) FROM ofertas_operacion WHERE intentos = 3 AND creada_en >= <hora en vivo> GROUP BY 1` ya no trae vacíos.
- **Qué NO tocar:** volver a 2 avisos; quitar el tope de tres ofertas (la insistencia sin fin); los 35 segundos de la oferta, el bono del conductor y el conductor de confianza.
