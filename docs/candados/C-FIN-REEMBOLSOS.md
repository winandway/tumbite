## C-FIN-REEMBOLSOS / C-FIN-DISPUTAS · Sin saldos negativos

- Qué: `reembolsoDeRecarga` descuenta solo la diferencia contra lo ya descontado; lo que el disponible no cubre queda como deuda y frena rutas nuevas. `disputaDeRecarga` retiene, libera o quita una sola vez cada paso.
- Candado: `finanzas.test.ts` (reembolso doble, deuda, disputa ganada y perdida), comprobado en rojo.
