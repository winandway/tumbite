## C-VIAJE-PRECIO-FIJO · Tarifa versionada y cotización con precio fijo (28 oct 2026)

- **Cómo funciona:** la tarifa de cada servicio de pasajeros por ciudad vive en `tarifas_viaje` (una sola activa; cambiar = cerrar y abrir otra, con auditoría). `POST /datos/viajes/cotizar` calcula base + km + minuto, nunca menos que el mínimo, recargo dinámico acotado por el tope y redondeo de la ciudad (`packages/compartido/src/viajes.ts`), y GUARDA la cotización en `cotizaciones_viaje` con vencimiento de 5 minutos: al pedir solo viaja su id.
- **Supuesto anotado [INF]:** sin mapa de rutas todavía, distancia = línea recta × 1,3 y tiempo a 24 km/h en moto. Se reemplaza por la ruta real cuando haya llave de mapas.
- **Prueba:** `packages/compartido/src/viajes.test.ts` y `rutas/viajesPasajero.test.ts`.
- **No tocar:** no aceptar un precio que venga de la app; no editar una tarifa en el lugar (las cotizaciones viejas apuntan a la suya).
