## C-ENLACE-INVITACION: el enlace de invitación de un repartidor abre su página, no la app Driver (10 nov 2026) — todos los países

- **Qué se rompió y cómo se veía:** el enlace que una empresa de Flex le manda a su conductor (`/driver/join/<código>`) abría la app web Divoox Driver, que respondía «página no existe». Estaba así en producción (comprobado el 10 nov: la dirección devolvía la app Driver). Lo destapó el recorrido en el navegador del enlace nuevo de flota propia (`/driver/fleet/<código>`).
- **Causa real:** `raizDeApp` (`apps/servidor/src/app.ts`) manda todo lo que empieza por `/driver/` a la app Driver; las dos páginas de invitación viven en el sitio.
- **Arreglo:** `raizDeApp` devuelve la raíz del sitio para `/driver/join/…` y `/driver/fleet/…`.
- **Prueba:** `apps/servidor/src/app.test.ts` (comprobada en rojo antes del arreglo) y el recorrido `e2e/recorrido/novedadesNov10.spec.ts`, que abre el enlace en el navegador.
- **No tocar:** una página pública nueva bajo `/driver/`, `/app/` o `/restaurant/` necesita su excepción aquí y su paso en un recorrido; una prueba de componente sola no ve este fallo.
