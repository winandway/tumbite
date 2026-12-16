## C-MAS-RESTAURANTE (30 oct 2026) — todos los países

- **Qué se rompió:** la pestaña «Más» de la app del restaurante solo tenía «Cerrar sesión» y unos tres puntos sueltos; el dueño no encontraba sus datos, horario, ganancias, reseñas ni equipo desde el celular.
- **Arreglo:** lista como la de DoorDash Merchant, armada por una sola pieza (`opcionesMasRestaurante` en `packages/compartido/src/masRestaurante.ts`) y pintada por `apps/restaurante/src/Mas.tsx`: «Tu restaurante» (datos y horario, ganancias, reseñas, equipo, configuración) y «Ayuda» (guías, soporte por WhatsApp si está configurado, términos). Cerrar sesión al final y la versión debajo. Borrar la cuenta sigue dentro de Configuración.
- **Candados:** `masRestaurante.test.ts` (opciones, destinos sin direcciones internas, inglés) y `e2e/recorrido/masRestaurante.spec.ts` (en rojo con la versión vieja, en verde con la nueva; capturas `docs/capturas/restapp-mas-*.png`).
