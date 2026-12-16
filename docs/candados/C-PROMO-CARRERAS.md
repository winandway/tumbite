## C-PROMO-CARRERAS y C-REGALO-VIEJO-VENCE (7 dic 2026, Richard) — Venezuela

- Pedido: desde el 12 dic, 5 carreras pagadas dan 5 USD, hasta el 31 dic y con tope; el regalo de bienvenida vence el 17.
- Cómo quedó: `promoCarreras.ts`. Config `promo_carreras` (sin fila no corre nada), `bono_bienvenida_gracia_hasta` y `bono_bienvenida_saldo_vence`. Una vez por cuenta y por número, celular confirmado, solo viaje real sin regalo, tope en la misma sentencia. Panel: «Regalos Divoox», arriba.
- No tocar: las apps publicadas muestran tal cual las frases de «falta» que manda el servidor; así la tarjeta cuenta las carreras sin compilar.
- Cómo comprobar: `saldoLotes.test.ts` (C-PROMO-CARRERAS).

- Camila sabe la promo por `promoParaCamila` (solo mientras corre y hay cupo; prueba en saldoLotes.test). No escribir fechas ni montos de la promo a mano en su conocimiento.
- C-REGALO-VIEJO-VENCE no acorta el regalo de las cuentas con rol repartidor: ese regalo intacto pasa a su saldo de conductor (C-BONO-PASA-A-CONDUCTOR). No quitar esa condición.
