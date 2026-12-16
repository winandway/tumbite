## C-EFECTIVO-EN · en qué se entrega el efectivo, aparte de la venta de saldo (9 dic 2026, aprobado por Gerencia) — Venezuela

- **Qué se rompió:** en Guayana la ciudad tenía `paga_en` USD. Yuswaldo tenía su fondo en bolívares y su saldo en dólares en 0, así que no podía pagar el código de 14 USD de Modesto. Cambiar `paga_en` a VES habría dejado prepago su saldo para vender.
- **Qué se hizo:**
  - Columna `agentes_ciudad.efectivo_en` ('USD', 'VES' o NULL; en COLUMNAS). NULL hereda `paga_en`.
  - `ciudadAgentes().efectivoEn` decide el código de cobro: crearlo, `ref_tasa` y `ref_monto`, el máximo en billetes enteros y `pagarCobro`. La venta de saldo y su modo prepago siguen con `paga_en`.
  - En «Ciudades», «Editar» hay dos líneas, cada una con su «?» (párrafo 24): «El efectivo se entrega en» y «Saldo para vender».
  - Si el fondo del Gerente está en una moneda y la ciudad entrega el efectivo en la otra: `me.monedaCruzada` pone un aviso rojo en su panel, `pagarCobro` responde 409 con campo `moneda` y Divoox lo ve en la campana.
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/servidor/src/cajaSinNegativo.test.ts`. El caso de Guayana: fondo en Bs, USD en 0, `efectivo_en`=VES y un cobro de 14 USD que se paga.
- **Qué NO tocar:** el PUT de la ciudad sin `efectivoEn` deja el valor como estaba, porque los paneles viejos no lo mandan. No volver a usar `paga_en` para el código de cobro.
