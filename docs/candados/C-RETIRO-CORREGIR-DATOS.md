## C-RETIRO-CORREGIR-DATOS · un retiro con los datos mal escritos se corrige o se devuelve sin llamar a Divoox (25 dic 2026, Gerencia, caso real de Valencia) — países donde el Gerente paga el retiro, hoy Venezuela · servidor, paneles, app Driver y Docs

- **Qué se rompió:** un conductor pidió su retiro por pago móvil con una cifra de más en la cédula. El Gerente no podía pagarlo, ni corregirlo, ni devolverlo; el conductor no podía pedir otro. Al pedir de nuevo, la app volvía a escribir la cédula mala.
- **Causa real:** el retiro copia banco, cédula y celular al nacer y ninguna ruta los cambiaba; solo el equipo podía anular. `guardadoDe` proponía el último retiro, aunque estuviera anulado, antes que la cuenta de cobro vigente.
- **Qué se hizo:**
  - El Gerente de la zona del retiro y su Gerente de Operaciones, cada uno con SU PIN: «Corregir datos» (`POST /agent/withdrawals/:id/fix`) y «Devolver al conductor» con motivo (`POST /agent/withdrawals/:id/return`).
  - El conductor corrige el suyo mientras siga en proceso (`PATCH /repartidor/retiro-pago-movil/:id`, «Corregir mis datos» en su billetera). Necesita la versión nueva de Driver.
  - Cada cambio queda en `retiros_pago_movil_cambios`: quién (Gerente, Operaciones o conductor), cuándo, el motivo, lo de antes y lo nuevo. Lo ven el Gerente y el equipo (solo lectura).
  - El conductor recibe un aviso cuando se lo corrigen o se lo devuelven, y lee el motivo en su historial.
  - Al pedir, sale escrita su cuenta de pago móvil vigente; si no tiene, su último retiro NO anulado.
- **Cómo comprobar (vista en ROJO quitando cada protección):** `npx vitest run --project servidor apps/servidor/src/retirosPagoMovilCambios.test.ts apps/servidor/src/gerentesOperaciones.test.ts`, `npx vitest run --project panel apps/panel/src/agente/Retiros.test.tsx apps/panel/src/panel/SuperRetirosPagoMovil.test.tsx` y `npx vitest run --project apps apps/repartidor/src/retiroPagoMovil`.
- **Qué NO tocar:**
  - Las dos sentencias (el registro y el cambio) van en la misma tanda y las dos exigen `estado = 'pendiente'`. Sin esa condición, un pago hecho en ese instante quedaría con datos que no son los que se pagaron, o con un registro falso.
  - Nunca se cambia el monto, el conductor ni la zona. El monto devuelto lo regresa el disparador del retiro, una sola vez.
  - El motivo que escribe el equipo al anular es interno: no se le manda al conductor. Solo le llega el que escribió su Gerente al devolver.
  - Al borrar la cuenta se vacían también los datos de antes, los nuevos y el motivo (`borrarCuenta.ts`).
- **Límite conocido:** la cédula se valida por forma (de 6 a 9 números, porque también hay RIF). Una cifra de más en una cédula de ocho números sigue pasando la validación: por eso se puede corregir.
