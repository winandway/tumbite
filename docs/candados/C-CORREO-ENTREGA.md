## C-CORREO-ENTREGA (30 oct 2026) — todos los países

- **Qué es:** como DoorDash, al entregar le llega al cliente un correo con la foto de la entrega y el enlace para calificar (`correoDeEntrega` en `apps/servidor/src/avisos.ts`, llamado después de la entrega; si el correo falla, la entrega ya quedó).
- **Privacidad:** la foto sigue privada; el correo usa un enlace propio (`fotos_entrega_publicas`, ficha de 32 letras al azar) servido por `GET /datos/entregas/foto/:token`, que vence a los 7 días (`DIAS_FOTO_ENTREGA`) y no se indexa. Entrega en mano (sin foto): correo sin imagen.
- **Candado:** `apps/servidor/src/correoEntrega.test.ts` (imagen en el correo, enlace sin sesión, inventado y vencido dan 404).
