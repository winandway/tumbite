## C-PILOTO (30 oct 2026) — todos los países

- **Qué es:** la lista de participantes autorizados del piloto en producción controlada (`docs/PLAN-LANZAMIENTO-PILOTO.md`). Superadmin → «Piloto»: agregar por el correo de la cuenta, quitar desde los tres puntos con confirmación, y el registro de quién entró, quién salió y quién lo hizo. Servidor: `apps/servidor/src/rutas/piloto.ts` (`esParticipante`), tablas `piloto_participantes` y `piloto_eventos`, sin claves foráneas a usuarios (lección de C-REWARDS-LIMPIEZA).
- **Candado:** `piloto.test.ts` (alta por correo sin importar mayúsculas, sin duplicar, baja anotada, correo sin cuenta con mensaje claro, solo el equipo) y `SuperPiloto.test.tsx` (agregar, lo escrito no se pierde al fallar ni al volver, quitar escondido en los tres puntos).
