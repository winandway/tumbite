## C-RESPUESTA-MOTIVO-PLANTILLA · Cuando la plantilla de WhatsApp no sale, la respuesta dice por qué (14 dic 2026, al vaciar la bandeja) — todos los países · servidor

- **Qué pasó:** al vaciar la bandeja, 17 personas que escribieron por WhatsApp recibieron la respuesta solo por aviso y correo. La plantilla `divoox_respuesta_soporte` estaba aprobada en Meta, pero el aviso de la aprobación llegó antes de desplegar el código, el servidor no la seguía todavía y la ignoró. La respuesta decía `enviado: true` y nadie veía que WhatsApp no había salido.
- **Causa real:** `responderComoEquipo` tiraba el motivo de `avisarPorWhatsapp` (`plantilla_no_aprobada`, `sin_permiso`, `tope`…).
- **Qué se hizo:** la entrega trae `plantilla: <motivo>` cuando quien escribió por WhatsApp no la recibió (`sin_cuenta` si no tiene cuenta) y se anota en el registro de errores. La sincronización de cada hora con Meta (C-WHATSAPP-PLANTILLAS-SYNC) anota la aprobación sola en menos de una hora.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/camila/respuestaEquipo.test.ts` (rojo sin el arreglo: «expected undefined to be 'sin_meta'»).
- **Qué NO tocar:** no quitar el campo ni tragarse el motivo. Una plantilla nueva tarda hasta una hora en usarse después de desplegar: antes de responder por la puerta, comprobar en `config.whatsapp_plantillas` que esté APPROVED.
