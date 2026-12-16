## C-VARIOS-GERENTES en el panel · «Hacer Gerente de Zona» y «Cambiar de zona» dejan sumar otro Gerente a una zona (30 nov 2026, orden de Richard por Gerencia) — todos los países · panel y guías

- **Qué cambió.** El servidor ya acepta varios Gerentes por zona (6c92f7fe1b, sesión de los 5 USD). El panel todavía bloqueaba la zona ocupada; ahora dice «Esta zona ya tiene Gerente: <nombres>. Se suma como otro Gerente de Zona…» y deja nombrar (`SelectorZona`, `gerentesPorZona` en `apps/panel/src/panel/HacerGerente.tsx`). Los textos de la sección, la guía pública «Gerente de Zona», la ayuda interna y la de postulaciones ya no dicen «un solo Gerente por zona».
- **Candado.** `apps/panel/src/panel/gerentesZona.test.tsx` (las dos pruebas de zona con Gerente), rojo comprobado (el botón seguía apagado).
- **Pendiente de la otra sesión.** La ayuda de «Agentes» (vender saldo) todavía dice que una zona tiene un solo Gerente vendiendo saldo.
