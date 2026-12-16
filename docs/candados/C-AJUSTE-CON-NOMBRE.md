## C-AJUSTE-CON-NOMBRE · Ningún conductor ve «Ajuste» a secas y un saldo negativo se explica (10 dic 2026, Richard: «los conductores no entienden Ajuste -$1.43») — todos los países

- **Qué pasaba.** Un pasajero canceló, Divoox le adelantó el cargo al conductor afectado y, en su viaje siguiente, otro conductor cobró esa deuda junto con la carrera. A ese segundo conductor se le anota en negativo (correcto, C-CARGO-AL-AFECTADO), pero Driver decía solo «Ajuste -$1.43» y «Disponible para retirar -$1.43».
- **Qué se hizo (solo textos y pantalla; el dinero se mueve igual).**
  - `GET /datos/billetera` dice de dónde salió cada movimiento (`origen`, por su referencia) y, en una cancelación cobrada, la fecha del viaje y cómo se pagó. No le pone `operacionId`: no cuenta como otra carrera.
  - Los nombres viven en una sola pieza, `packages/compartido/src/movimientos.ts` (Driver y la billetera web): «Cancelación que cobraste para Divoox», propina extra, devolución, publicidad, premio, regalos pasados al saldo, regalos pagados, cobro en efectivo. Un origen desconocido dice «Ajuste hecho por Divoox».
  - Saldo negativo: «Se descontará de tus ganancias», el monto sin signo y de qué es; no se habla de retirar ni de mínimos. Es verdad porque el saldo es la suma de `movimientos`: se compensa solo con lo que se abone después y nada se cobra aparte.
  - Al terminar el viaje, `deudaAnterior` en la respuesta de «terminar» y Driver desglosa total, carrera y cancelación anterior cuando cobra en mano.
  - Con tarjeta NO se afirma que la cobró: la autorización es solo por el precio del viaje (fallo de dinero abierto, ver abajo).
  - Guía pública del conductor «Entiende tus movimientos de Ganancias» (capturas con `scripts/docs/capturar-movimientos.mjs`).
- **Candado.** `packages/compartido/src/movimientos.test.ts`, `apps/servidor/src/billeteraCarreras.test.ts` y el caso C-CARGO-AL-AFECTADO de `rutas/viajesPasajero.test.ts` (rojo comprobado antes del arreglo).
- **Qué NO tocar.** Un movimiento nuevo con concepto `ajuste` lleva referencia propia y su nombre en `movimientos.ts` y en el CASE de la billetera. Si algún día un saldo negativo se cobra por otra vía, cambiar el texto «No tienes que pagar nada ahora».
- **Abierto (dinero, NO se tocó aquí).** En un viaje con tarjeta, la captura es `min(total, autorizado)` y la autorización es el precio cotizado: la cancelación anterior (y la espera) no se le cobra al pasajero, pero la deuda se marca cobrada y se le descuenta al conductor. Leído en el código el 10 dic, sin reproducir con prueba.
