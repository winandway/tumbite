## C-CELULAR-HONESTO — un celular nunca confirmado no sale «Celular confirmado» (29 nov 2026, orden de Richard por Gerencia) — todos los países

- **Qué se rompió.** La barra de activación del panel mostraba «Celular confirmado» en verde a conductores que nunca escribieron el código.
- **Causa real.** El paso del celular salía de la puerta del código: donde hoy no se exige (cuentas de antes del código, o sin canal para ese número), no había falta y el paso se daba por hecho.
- **Qué se hizo.** `barraActivacion` lee `telefono_verificado_en` en la misma consulta del KYC. Sin confirmar, el paso queda pendiente y opcional (no frena a nadie); confirmado, en verde. El texto del panel dice «Celular confirmado por código».
- **Candado.** `celularHonesto.test.ts`. Rojo: dar el paso por hecho sin mirar la fecha → falla.
- **Qué NO tocar.** No hacerlo obligatorio: frenaría a cuentas viejas que hoy trabajan.
