## C-MARCAS-VIAJAN-CON-LA-CUENTA · las marcas de la bitácora que el código vuelve a leer viajan con la cuenta al mudar un estado (25 dic 2026, Richard: pendientes antes del primer corte) — Venezuela · servidor

- **Qué se rompió:** nada en producción (ningún estado atiende todavía desde su base). La bitácora del equipo se queda en la central, pero cuatro anotaciones son además una marca que el código lee en la base de la cuenta: «a esta persona la mira una persona, no el robot», la constancia ya usada en un fondo del Gerente (dos acciones) y el traspaso ya devuelto a ganancias. Al mudar un estado, el robot habría vuelto a decidir solo a quien el equipo corrigió, y una constancia vieja se habría podido usar otra vez.
- **Causa real:** `auditoria_admin` no viaja y esas lecturas usan la base de la cuenta.
- **Qué se hizo:** en el paso «directorio» de la mudanza, `copiarMarcasDeBitacora` copia al estado las marcas de las cuentas mudadas (lista cerrada `MARCAS_DE_BITACORA`), con quien las firmó como reflejo. La copia queda anotada como reflejo: una reversión no la devuelve duplicada.
- **Cómo comprobar (vista en ROJO sin la copia):** `apps/servidor/src/marcasViajanConLaCuenta.test.ts`.
- **Qué NO tocar:** una marca nueva leída desde la bitácora entra en `MARCAS_DE_BITACORA` en el mismo cambio.
