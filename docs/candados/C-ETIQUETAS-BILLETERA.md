## C-ETIQUETAS-BILLETERA · cada movimiento con el nombre de lo que pasó (9 dic 2026) — todos los países · servidor, Driver y billetera web

- **Qué se rompió:** el cobro en efectivo con el Gerente se veía como «Retiro a tu banco» y pasar las ganancias al saldo se veía como «Ajuste».
- **Qué se hizo:**
  - `/datos/billetera` manda `origen` según la referencia: `cobro-efectivo:`, `cobro-efectivo-devuelto:`, `regalo-a-saldo:` y `saldo-divoox:`.
  - Driver nombra cada movimiento desde UNA pieza, `apps/repartidor/src/billetera/etiquetaMovimiento.ts`.
  - La billetera web (`apps/panel/src/panel/Billetera.tsx`) usa las mismas etiquetas.
  - Las etiquetas son «Cobro en efectivo con tu Gerente», «Código vencido: volvió a tus ganancias» (también sale al cancelar el código: el disparador usa la misma referencia) y «Pasaste a tu saldo para trabajar».
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/servidor/src/billeteraEtiquetas.test.ts apps/repartidor/src/billetera/etiquetaMovimiento.test.ts`.
- **Qué NO tocar:** en el CASE, `cobro-efectivo-devuelto:%` va ANTES que `cobro-efectivo:%`.
