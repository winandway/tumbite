## C-VIAJE-SEGURIDAD · Emergencia y viaje compartido (28 oct 2026)

- **Emergencia:** el pasajero (`POST /datos/viajes/:id/emergencia`) y el conductor (`POST /datos/conductor/operaciones/:id/emergencia`) tienen botón de emergencia. Queda en `emergencias_viaje` con la ubicación, le llega por correo al equipo (ADMIN_CORREOS), y la app llama al número del país (`numeroEmergencia`: 911 en EE. UU., Venezuela y México; 123 en Colombia). La app llama PRIMERO aunque falle el aviso.
- **Compartir el viaje:** `POST /datos/viajes/:id/compartir` da un enlace largo y secreto (`/ride/<código>`) que muestra el viaje en vivo sin cuenta (`GET /datos/publico/viaje/:código`). Solo se guarda la huella del código; la página no se indexa ni se guarda en caché, y deja de mostrar el viaje cuando termina.
- **Prueba:** `rutas/viajesPasajero.test.ts` (M6); el apagado al terminar comprobado en rojo.
- **No tocar:** nunca guardar el código del enlace en claro; nunca mostrar el viaje compartido después de terminado.
