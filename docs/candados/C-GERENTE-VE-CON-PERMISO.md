## C-GERENTE-VE-CON-PERMISO (7 dic 2026) — todos los países

- **Qué pasaba:** desde C-EQUIPO-CONTACTAR el líder de un equipo veía en el mapa a sus conductores conectados, y la política de privacidad no lo decía ni el conductor lo aceptaba. El auditor de tiendas frenó la Driver 0.1.93 (regla de datos del usuario de Google).
- **Qué se hizo:** tabla `permisos_ubicacion_equipo` (permiso por equipo); el servidor no manda la ubicación de quien no aceptó, así quedan cubiertas las apps viejas; Driver pregunta en el inicio («Permitir» / «Ahora no») y lo apaga en «Mi equipo»; el mapa del líder dice cuántos no comparten; la política declara lo que ve el líder, lo que el equipo ve del Gerente y el viaje para otra persona.
- **Cómo se comprueba:** `apps/servidor/src/clientesGerente.test.ts` (en rojo si se quita `permitido &&` de `ubicacionVisible`) y `apps/repartidor/src/grandes/permisoUbicacion.test.ts`.
- **Qué NO tocar:** nunca mandar la ubicación de un miembro a su líder sin ese permiso; un dato nuevo que vea el líder se declara en `legales.ts` en el mismo cambio.
