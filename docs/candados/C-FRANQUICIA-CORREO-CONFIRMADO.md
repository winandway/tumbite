## C-FRANQUICIA-CORREO-CONFIRMADO · El acceso por correo exige el correo confirmado (27 oct 2026)

- Qué se rompía: la auditoría de Divoox Flex encontró que registrar (o cambiar la cuenta a) el correo del dueño o de un manager de una franquicia sin cuenta abría su panel; lo mismo con `revisores` y `CORREOS_REVISOR` (se saltaba la regla de distancia).
- Arreglo mínimo: `rolEn`, `/mi-franquicia` y `enlazarDueno` en `rutas/franquicias.ts` solo aceptan el correo si `usuarios.correo_confirmado_en` no es nulo (el acceso por `dueno_id` sigue igual); `esRevisor` en `rutas/operacion.ts` exige lo mismo; las cuentas que crea el superadmin para los revisores nacen confirmadas (`rutas/superadmin.ts`).
- Candado: `rutas/franquicias.test.ts` («registrar una cuenta con el correo del dueño… NO abre la franquicia»), comprobado en rojo sin la corrección el 27 oct 2026; `revisores.test.ts` (cuentas confirmadas). Las pruebas que asignan por correo ahora confirman con `m.confirmarCorreo(id)`.
- No tocar: la condición `correo_confirmado_en IS NOT NULL`.
