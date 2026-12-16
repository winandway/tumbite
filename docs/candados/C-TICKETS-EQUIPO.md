## C-TICKETS-EQUIPO (29 oct 2026) — todos los países

- **Qué faltaba:** los tickets no tenían prioridad, nadie quedaba a cargo y cada respuesta se escribía desde cero.
- **Arreglo:** columnas `tickets.prioridad` (urgente, alta, normal, baja; por defecto normal) y `tickets.asignado_a` (vía COLUMNAS); tabla `respuestas_guardadas`. `PATCH /datos/admin/tickets/:id` acepta estado, prioridad y asignadoA (solo alguien del equipo); la bandeja ordena por prioridad y filtra `asignado=mios|sin`; `GET`, `POST` y `DELETE /datos/admin/tickets/plantillas` (declaradas antes de `/admin/tickets/:id`). Pantalla del ticket en `Superadmin.tsx`: Prioridad, A cargo de, Respuesta guardada y «Guardar este texto como respuesta».
- **Pruebas:** «C-TICKETS-EQUIPO» en `rutas/tickets.test.ts` y en `panel/Superadmin.test.tsx`.
