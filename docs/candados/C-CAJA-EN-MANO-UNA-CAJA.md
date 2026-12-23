## C-CAJA-EN-MANO-UNA-CAJA · cada pago del Gerente baja una sola caja, la suya (23 dic 2026, Gerencia) — Venezuela (todo país donde el Gerente tiene dos cajas) · servidor, superadmin y panel del Gerente

- **Qué se rompió:** en la caja del Gerente, «Debe tener en la mano» (en dólares) restaba todo lo pagado válido, también lo que ya había salido del fondo en bolívares. En la prueba, un retiro de 2 USD pagado en bolívares bajó bien el fondo (de 5.000 a 3.118,46 Bs) y además bajó «en mano» de 50 a 48 USD. Era solo un número en pantalla: el libro y el saldo para vender no se movían dos veces.
- **Causa real:** `cajaDelGerente` (`apps/servidor/src/cajaGerente.ts`) calculaba `enMano = enviado − pagadoValido`. «Enviado» son solo dólares del libro; «pagadoValido» sumaba los pagos de las dos cajas.
- **Qué se hizo:**
  - `enMano = enviado − pagadoValidoUsd`: solo lo pagado en dólares (`monedaPago === 'USD'`). Los retiros con `pago_monto_local` y los cobros en efectivo en VES bajan solo el fondo en bolívares (`fondoBsDelGerente`), como ya hacían.
  - `totales` conserva `pagadoValido` (el total de las dos cajas) y suma `pagadoValidoUsd` y `pagadoValidoDesdeFondoBs` (este último en su equivalente en dólares). En el CSV, la línea de antes se parte en dos: «Pagado a conductores en dólares, válido (USD)» y «Pagado a conductores desde el fondo en bolívares, válido (equivalente en USD)». Las dos suman el total de antes, así que el dato no se pierde. El cobro en efectivo en bolívares dice en el CSV los bolívares que salieron del fondo.
  - La alerta de la caja (`alerta`, `alertasDeCaja`) mira la caja con la que paga: con fondo en bolívares, ese fondo; si no, los dólares en la mano. Los dólares para vender ya no encienden «tiene dinero en la mano» cuando el fondo en bolívares está en cero; esa falta tiene su propio aviso, C-CAJA-SIN-NEGATIVO.
  - Panel del Gerente: «Todas mis zonas» (`apps/panel/src/agente/Zonas.tsx`) muestra el fondo en bolívares si lo tiene, igual que su pestaña de Retiros. `Operaciones.tsx` es la caja del Gerente de Operaciones, no la del Gerente de Zona: no se toca.
  - No cambió el libro, ni los disparadores, ni ningún dato guardado.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/cajaEnManoUnaCaja.test.ts`. Con la cuenta vieja, «en mano» quedaba en 43 USD en vez de 50, y la alerta salía sin fondo en bolívares. El Gerente que solo maneja dólares queda igual.
  - `apps/panel/src/agente/Zonas.test.tsx` (con fondo en bolívares, la caja dice Bs.).
  - `apps/servidor/src/cajaGerente.test.ts` se ajustó: sus dos retiros se pagan en bolívares, así que «en mano» queda en 100 USD.
- **Qué NO tocar:**
  - no volver a restar de «en mano» lo pagado en bolívares;
  - no quitar `pagadoValido` (lo leen el panel y el CSV);
  - si un pago nuevo puede salir de otra caja, su `monedaPago` dice cuál.
