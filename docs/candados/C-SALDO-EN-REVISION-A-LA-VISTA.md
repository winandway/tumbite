## C-SALDO-EN-REVISION-A-LA-VISTA · El conductor ve lo que Divoox está revisando (11 dic 2026, Guayana) — todos los países · servidor

- **Qué se rompió.** Modesto Farfán y Alexis Méndez terminaron viajes pagados con Saldo Divoox que quedaron «en revisión». En su app no aparecían en ningún total: «Total de hoy 0,00 · 0 carreras».
- **Causa real.** `regalosEnRevision` (la línea «Divoox está revisando este regalo» de la tarjeta de saldo de Driver) solo leía la tabla vieja `regalos_en_revision`; los pagos con Saldo Divoox retenidos viven en `usos_saldo_divoox` con `estado = 'en_revision'`.
- **Qué se hizo.** La misma lectura suma los dos (monto y viajes). Sin compilar la app: el campo ya existía.
- **Cómo comprobar.** `rutas/saldoCliente.test.ts` («un viaje que no parece real queda en revisión…»): rojo comprobado sin la parte de `usos_saldo_divoox`.
- **Falta (app).** La línea «1 viaje en revisión» dentro de «Total de hoy» de Ganancias necesita compilar Driver: va con el próximo tren de apps.
