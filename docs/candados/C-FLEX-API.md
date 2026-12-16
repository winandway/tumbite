## C-FLEX-API · Claves de integración acotadas e idempotencia obligatoria

- Qué: `empresa_claves` guarda solo el hash y el prefijo; el secreto `dvxk_…` se devuelve una vez. Permisos de una clave ⊆ `PERMISOS_CLAVE_API` (nunca miembros, claves ni dinero: `soloPersona()` en las rutas de equipo, conductores y claves). Una clave de otra empresa responde 401 sin pistas. 60 peticiones por minuto por clave (429). Toda creación exige `Idempotency-Key` (`conIdempotencia`: reserva la clave con `INSERT OR IGNORE` ANTES de hacer nada; misma clave + mismo cuerpo = misma respuesta; otro cuerpo = 409).
- Candado: `flex.test.ts` («la clave se muestra una vez…», «límite…», «la misma Idempotency-Key…»).
