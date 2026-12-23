## C-REFERENCIA-UNICA-RETIRO · una referencia paga un solo retiro de ese Gerente (23 dic 2026, Gerencia) — todos los países · servidor y panel del Gerente

- **Qué se rompió:** `pagarRetiroPagoMovil` guardaba la referencia del pago sin mirar si ese Gerente ya la había usado en otro retiro. Con una sola transferencia, un Gerente podía marcar pagados dos retiros. En producción ya pasó una vez. El fondo del Gerente y las recargas ya frenaban el comprobante repetido; los retiros no.
- **Causa real:** el UPDATE que marca pagado no tenía ninguna condición sobre la referencia.
- **Qué se hizo:**
  - La comprobación va en la MISMA sentencia que paga: `AND (?12 = 1 OR NOT (<repetida>))`. Así dos toques a la vez no la saltan. Solo cuentan los retiros pagados por ese mismo Gerente, sin contar el propio retiro.
  - La referencia se compara limpia, sin espacios, puntos ni guiones, en mayúsculas y sin ceros delante (`referenciaLimpia` y `sqlReferenciaLimpia`). «0012-3456» es la misma que «123456». Una referencia vacía no frena.
  - Si está repetida, el retiro sigue por pagar y el Gerente lee «Esa referencia ya la usaste en otro retiro. Revisa el número en el comprobante de este pago.» (409, campo `referencia`, código `referencia_repetida`), en español y en inglés.
  - «El número es correcto» (`confirmarReferencia: true`) cubre el caso de dos bancos que repiten un número corto. El retiro se marca pagado con `revision = 'referencia_repetida'`, y `estadoCaptura` lo da como «revisar». No resta como válido en la caja hasta que el equipo lo marque «Sí coincide» o «No coincide».
  - La caja del equipo lo muestra con «Usó esta referencia en otro retiro (número)».
  - Repetir el mismo pago porque se perdió la respuesta sigue devolviendo el mismo retiro, sin error.
  - Los cobros en efectivo no guardan referencia: no aplica.
  - No hay índice único, porque producción ya tiene un par repetido y rompería la publicación. Los datos viejos no se tocaron.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/retirosPagoMovil.test.ts -t REFERENCIA-UNICA` y `npx vitest run apps/panel/src/agente/Retiros.test.tsx apps/panel/src/panel/cajaGerente.test.tsx -t REFERENCIA-UNICA`. Con el código de antes, la segunda referencia marcaba pagado el otro retiro (200 en vez de 409).
- **Qué NO tocar:**
  - No poner un índice único sobre `referencia`.
  - No sacar la comprobación de la sentencia que paga.
  - No mostrarle al conductor la marca de revisión (`aRetiro` no la lleva).
