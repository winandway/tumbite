## C-FLEX-VEHICULO-DRIVER (ampliado) — aceptar nunca falla con el conductor en operación

- **Qué falló en producción el 1 nov:** aceptar la invitación dio 500 porque el conductor de la demostración tenía una ruta en curso y el disparador `repartidores_vehiculo_fijo_en_operacion` no deja cambiar el vehículo activo.
- **Arreglo:** el vehículo se crea igual, y queda como activo solo si no tenía uno y no está en operación; todo dentro de `asegurarVehiculoSinFrenar` (nunca frena aceptar, vincular ni avisar). El aviso «ya llega» usa el activo o, si falta, el último registrado.
- **Prueba:** `invitarConductor.test.ts` → «aceptar nunca falla aunque el conductor esté en plena operación», comprobada en rojo.
- **Ampliado el 1 nov:** también se acepta con el enlace (`POST /conductor/invitacion-enlace/:token/aceptar`), porque en Divoox una cuenta tiene un solo papel: quien ya usa su celular o su correo como cliente crea su cuenta de Driver con otros y pega el enlace en el inicio de Driver («¿Una empresa te invitó? Pega su enlace»). El enlace sirve una sola vez. Prueba en `invitarConductor.test.ts`, comprobada en rojo.
