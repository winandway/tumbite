## C-SALDO-PREPAGO-GERENTE (8 dic 2026) — Venezuela (todo país que paga en su moneda)

- **Qué pidió Richard:** el «Saldo para vender (USD)» es prepago. Vende 10 USD, cobra 10 × la tasa del día y le salen 10 USD de su saldo. Sin saldo no vende.
- **Cómo quedó:** `apps/servidor/src/saldoPrepagoGerente.ts`. Los disparadores de la base NO se cambian (corren en producción): la venta sigue subiendo la deuda y, en la MISMA tanda, dos filas (`venta_prepagada`) bajan el saldo y cancelan esa deuda. La anulación hace lo contrario. Ids fijos: repetir no duplica.
- **La comisión es un ajuste por ciudad** (`agentes_ciudad.comision_saldo`, en COLUMNAS; «Ciudades», «Editar», «Comisión del saldo que vende»): `sumar_saldo` (de fábrica: el lunes la liquidación suma su comisión a su saldo y queda pagada «SUMADA-AL-SALDO»), `pago_aparte` (la liquidación queda pendiente) o `descuento_carga` (paga 90 y recibe 100 al cargar, fila `bono_carga`; la semana no genera comisión). Richard decide cuál; hasta entonces rige la a.
- **Donde se paga en dólares no cambia nada:** la venta deja deuda como siempre.
- **Pruebas:** `apps/servidor/src/saldoPrepagoGerente.test.ts` (en ROJO con la venta de antes) y `apps/panel/src/panel/comisionSaldoCiudad.test.tsx` (en ROJO sin el selector).
- **No tocar:** nunca cambiar los disparadores `ventas_saldo_agente_acredita` ni `cobros_efectivo_paga` (se compensan en código); nunca sumar la comisión dos veces (la referencia `comision-saldo:<liquidación>` es única).
