## C-INTENTOS: tope del PIN de entrega y límite de entrada persistente (F19, 18 oct 2026)

- **Qué faltaba:** el PIN de entrega (en mano y recogida) se podía probar sin límite; el límite de intentos de entrar/registro/recuperar vivía en la memoria de un aislado (se reinicia solo y no se comparte).
- **Qué se hizo:** `apps/servidor/src/pin.ts` → `verificarPinEntrega` (a la quinta equivocación, 423 y el PIN queda bloqueado; `pines_entrega.intentos` en COLUMNAS); `limiteIntentosPersistente` en `seguridad.ts` con la tabla `intentos_limite` (UPSERT con ventana) para entrar, registro, recuperar y restablecer.
- **Pruebas:** `apps/servidor/src/seguridadIntentos.test.ts` (5; incluye que `operacion.ts` ya no compara el PIN a mano y que `app.ts` usa el persistente).
- **Qué NO tocar:** no volver a `pin !== pinFila.pin` suelto; la tabla se crea sola en el middleware porque corre ANTES de `asegurarEsquema`.
