## C-FLEX-INVITACIONES · Nadie entra a una empresa por registrar un correo

- Qué: el acceso a una empresa es SOLO por una fila activa en `empresa_miembros` (`apps/servidor/src/flex/autorizacion.ts`, `actorDeEmpresa`). Esa fila nace al crear la empresa (dueño) o al ACEPTAR una invitación: token aleatorio de 32 bytes, en la base solo su SHA-256, vence a los 7 días, uso único (`UPDATE … WHERE estado = 'pendiente'` en el mismo lote que la membresía), MISMO correo y `correo_confirmado_en` no nulo, revocable, auditado.
- Candado: `apps/servidor/src/flex/flex.test.ts` («solo el hash queda en la base…», «vencida o revocada…»), comprobado en rojo el 27 oct 2026.
- No tocar: `tieneCorreoConfirmado` en la aceptación ni el `WHERE estado = 'pendiente'`.
