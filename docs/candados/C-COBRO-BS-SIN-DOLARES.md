## C-COBRO-BS-SIN-DOLARES (11 dic 2026) — Venezuela (todo país que paga en su moneda)

- **Qué se rompió:** el Gerente de Zona de Ciudad Guayana tenía unos 122.000 Bs de fondo para pagar y 0 de saldo para vender en dólares. «Pagar» salía apagado sin decir por qué, y la pantalla del cobro decía que no alcanzaba. Un conductor se quedó esperando su efectivo. En producción no se había pagado ni un solo código.
- **Causa real:** al nacer las dos cajas (C-GERENTE-DOS-CAJAS) solo `pagarCobro` aprendió a mirar el fondo en bolívares. El botón del panel (`sinFondo`), la pantalla del cobro (`alcanzaFondo`), el `hayFondo` del Gerente de Operaciones y el aviso de fondo bajo seguían mirando el fondo en dólares.
- **Qué se hizo:** donde la ciudad paga en bolívares, las cinco cosas miran el fondo en bolívares; el recibo dice lo que queda en bolívares; la lista del superadmin ya no pinta en rojo el saldo para vender; y «Pagar» apagado dice por qué.
- **Cómo comprobar:** `apps/servidor/src/cobroBsSinDolares.test.ts` y `apps/panel/src/agente/pagarBs.test.tsx` (los cinco casos en ROJO con el código de antes). Las dos usan un Gerente con 0 dólares.
- **Qué NO tocar:** donde `pagaEn` es `VES`, ninguna pantalla decide si se puede pagar mirando `fondo` (dólares). Toda prueba de pago en bolívares va con el fondo en dólares en 0 (la prueba vieja le ponía 5.000 y por eso no lo vio).
