## C-VENCIDO-POR-FECHA · La fecha leída manda sobre el «vencido» del modelo (1 dic 2026) — todos los países

- **Qué pasó.** Una licencia que vence el 2029-04-08 salió «Parece vencido» y en rojo. El modelo leyó bien la fecha y, en la misma respuesta, dijo `vencido: si`.
- **Qué se hizo.** `vencidoPorFecha` en `verificacionIa.ts`: si la lectura trae una fecha válida, el vencido se decide con esa fecha frente a hoy. Las lecturas ya guardadas se corrigen al mostrarlas, sin escribir nada:
  - `lecturaGuardadaConFecha` y `colorGuardadoConFecha`, en la ficha (`kycSimple.ts`, `kyc.ts`) y en la bandeja (`kycBandeja.ts`);
  - el SQL de `rezagados.ts`.
    La comprobación automática sigue sin rechazar nunca. El aviso del número que no cuadra dice ahora «Puede ser un error de lectura: compáralo en las dos fotos».
- **Candado.** `vencidoPorFecha.test.ts` (rojo comprobado) y `kycSimple.test.ts`, «la licencia de moto con fecha futura…».
