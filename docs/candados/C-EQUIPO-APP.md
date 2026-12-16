## C-EQUIPO-APP y C-APP-SIN-CIERRES — «Equipo» cerraba la app del restaurante (2 nov 2026) — todos los países

- **Qué se rompió:** en la app de restaurantes, Más → Equipo cerraba la app («Divoox Restaurants falló»). Causa real: la pantalla esperaba `{ miembros }` y el servidor manda `{ miRol, equipo }`; `d.miembros.map` sobre algo que no existe tiró la app entera, porque ninguna app tenía red de seguridad.
- **Qué se hizo:** (1) `MasPantallas.tsx` lee `equipo`. (2) Cada app exporta `ErrorBoundary` en `src/app/_layout.tsx` con `PantallaConFallo` (`packages/movil/src/PantallaConFallo.tsx`): si una pantalla falla se ve «Algo falló en esta pantalla» con «Volver» (atrás o al inicio) y la app no se cierra. (3) El fallo llega a `POST /datos/app/error` (`rutas/erroresApp.ts`) y queda en `errores_servidor` con método `APP` y ruta `<app>:<pantalla>`.
- **Pruebas:** «C-EQUIPO-APP» en `rutas/restauranteMas.test.ts` y `rutas/erroresApp.test.ts` (las dos en rojo sin el arreglo).
- **Qué NO tocar:** no quitar el `ErrorBoundary` de ningún `_layout.tsx`.
