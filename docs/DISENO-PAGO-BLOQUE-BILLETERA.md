# Pago del bloque de Flex al conductor por la billetera de Divoox (C-FLEX-PAGO-BLOQUE-BILLETERA) — diseño, APAGADO

> Estado (21 dic 2026): **diseñado, sin construir.** Encenderlo es decisión de Richard. Construirlo toca el
> módulo `billetera` (riesgo alto) y la tabla `libro` de la base (módulo `base`, ROJO): necesita su papel
> en `docs/autorizaciones/` y la firma `Aprobado-por: Gerencia` en un commit aparte.

## Qué pasa hoy

- La empresa fija `pago_bloque` (centavos) al asignar, ofrecer o publicar un bloque abierto
  (C-FLEX-PAGO-BLOQUE, C-FLEX-BLOQUES-ABIERTOS). El conductor lo ve en Driver.
- Ese pago **no se mueve por Divoox**: la empresa le paga al conductor por fuera, como hasta ahora.
- La billetera de la empresa (`libro`, cuenta `empresa:<id>`, bolsillos `prepago`, `reservado`,
  `deuda_cliente`) solo paga las comisiones de Divoox.

## Por qué no se construyó en esta rama

- La tabla `libro` limita los bolsillos con un `CHECK` (`prepago`, `reservado`, `comisiones`, `punto`,
  `deuda_cliente`, `directo`). Para guardar lo que se le debe al conductor hace falta un bolsillo nuevo
  (`pagos_conductor`), y en SQLite eso exige rehacer la tabla (no se arregla con `CREATE … IF NOT EXISTS`).
  Es una migración del módulo `base`, en rojo.
- El dinero que el conductor gana por Flex tiene que poder retirarse. El saldo de hoy del conductor es
  prepago para pagar comisiones y los bonos no se retiran (regla «bonos no se retiran»): mezclarlos sería un error.

## Diseño propuesto (como Amazon Flex: el bloque se paga al terminarlo)

1. **Al tomar o aceptar el bloque**, junto a la comisión, se aparta `pago_bloque` del `prepago` de la
   empresa al `reservado` (referencia `bloque:<ruta>:reservado`). Sin saldo, el bloque no sale (409 claro).
2. **Al cerrar la ruta** (`cerrarCobroRuta`), si el interruptor está encendido: `reservado −pago` de la
   empresa y `pagos_conductor +pago` en la cuenta `conductor:<id>` (referencias únicas `bloque:<ruta>:pago:*`).
   Si la ruta se cancela antes de salir, lo apartado vuelve al `prepago`.
3. **El conductor** ve en Driver «Ganado en bloques» (verde, tarjeta de billetera) y lo retira con el retiro
   que ya existe, en la moneda de la empresa.
4. **Interruptor global** `flex_pago_bloque_billetera` en Configuración (por país), apagado de fábrica. Apagado,
   no se aparta ni se paga nada.
5. **Pruebas en rojo:** apartar sin saldo, pagar una sola vez aunque el cierre se repita, devolver al cancelar,
   e interruptor apagado sin movimientos. Solo en el sitio de pruebas y con Stripe en modo prueba.

## Lo que decide Richard

- Si el pago del bloque pasa por Divoox o sigue por fuera.
- Si Divoox cobra algo por mover ese pago.
