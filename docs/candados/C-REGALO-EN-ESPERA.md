## C-REGALO-EN-ESPERA · con el tope del día lleno, el regalo de bienvenida queda en espera y llega solo (2 dic 2026, Richard por Gerencia: «nunca se queda sin regalo») — todos los países

- **Qué pasó.** El 1 dic, en Ciudad Guayana, la regla de bienvenida llenó su tope de 24 horas y dos clientes que confirmaron el celular después se quedaron sin sus 5 USD: `acreditarBienvenida` devolvía «sin presupuesto» y no los dejaba en ninguna fila.
- **Qué se hizo.** Al no caber, la cuenta entra en `saldo_bienvenida_pendiente` (la fila que ya recorre el reloj, paso `bienvenidas_pendientes`, de a 25 por minuto) y se acredita sola apenas el tope o el presupuesto lo permiten. Solo sale de la fila si el regalo entró de verdad. La alerta al equipo sale una vez, al entrar en la fila. El panel de Clientes lo dice: «queda en espera y le llega solo apenas vuelva a caber».
- **Candado.** `rutas/saldoLotes.test.ts`, «C-REGALO-EN-ESPERA» (rojo comprobado con el código viejo) y `rutas/clientesNuevos.test.ts`.
- **Qué NO tocar.** No volver a borrar de la fila a quien no recibió el regalo. Los montos y topes de cada regla son decisión de Richard.
