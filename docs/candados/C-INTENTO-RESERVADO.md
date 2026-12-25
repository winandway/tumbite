## C-INTENTO-RESERVADO · El intento de un código se cuenta antes de comparar (24 dic 2026, auditoría de seguridad) — todos los países · servidor

- **Qué se rompió.** Tres contadores de intentos leían primero («¿lleva menos de cinco?») y sumaban después: el código para recuperar la cuenta o entrar, el código que confirma el celular y el PIN de entrega de un pedido. Varias peticiones a la vez leían todas el mismo cero. La prueba lo midió: de treinta intentos simultáneos se comparaban los treinta, no cinco.
- **Qué se hizo.** El intento se reserva en la misma sentencia que comprueba el tope y la vigencia (`UPDATE … SET intentos = intentos + 1 WHERE intentos < tope … RETURNING`), y solo entonces se compara. Un PIN correcto devuelve el intento que reservó. Es el mismo patrón que ya usaba la entrada del Gerente.
- **Cómo comprobar.** `npx vitest run apps/servidor/src/intentoReservado.test.ts apps/servidor/src/seguridadIntentos.test.ts` (en rojo con el código anterior: 30 comparados en vez de 5).
- **Qué NO tocar.** Nunca volver a «leer el contador y después sumar» en un código o un PIN. Un contador nuevo copia este patrón.
