## C-SMS-EQUIPO — lo urgente también llega al equipo por SMS (1 nov 2026, EE. UU.)

- **Qué hay:** `smsEquipo(env, tipo, texto)` en `apps/servidor/src/avisosEquipo.ts`: manda SMS a los administradores activos con teléfono que reciben ese tipo de aviso (`correosEquipo`). Se usa en el botón de emergencia del repartidor (`seguridadRepartidor.ts`) y cuando una pieza del canario pasa a rojo (`canario.ts`; la recuperación va solo por correo).
- **Respeta** los países encendidos (C-SMS-PAISES) y nunca frena: si el SMS no sale, el correo ya salió.
- **Prueba:** `apps/servidor/src/smsEquipo.test.ts`, comprobada en rojo.
