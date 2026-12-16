## Menores del revisor del pulido (14 nov 2026) — todos los países

- **C-PROGRAMADO-CANCELAR-PRIMERO:** si la tarjeta de un viaje programado falla a la hora, `rutas/viajesProgramados.ts` cancela PRIMERO el viaje y DESPUÉS suelta la retención (al revés, un conductor que aceptaba en ese instante quedaba con un viaje asignado sin dinero retenido). Prueba: `rutas/viajesProgramados.test.ts` (el viaje ya está cancelado cuando sale la anulación; en rojo con el orden anterior).
- **C-PROGRAMADO-ANULAR-REINTENTO:** `ErrorStripe` guarda el código de Stripe; `anularAutorizacionProgramada` repite UNA vez tras 1,5 s si Stripe responde `idempotency_key_in_use` (la primera petición todavía en curso). Un rechazo de verdad no se repite. Prueba: `menoresPulido.test.ts`.
- **C-RELOJ-PAUSA-DIAGNOSTICO:** `/datos/interno/diagnostico/vivo` dice `relojEnPausa` con `relojEnPausa(c.req.url)` (en local no hay pausa), no con la constante. Prueba: `menoresPulido.test.ts`.
- **C-NOINDEX-ES:** `RUTAS_PRIVADAS` (`/t/`, `/ride/`, `/deliver/`) llevan `X-Robots-Tag: noindex, nofollow` también con `/es` delante. Prueba: `menoresPulido.test.ts`.
