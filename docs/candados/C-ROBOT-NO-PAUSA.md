## C-ROBOT-NO-PAUSA · Lo que pide de nuevo el robot nunca pausa a un conductor (25 dic 2026, EMERGENCIA, Richard por Gerencia) — todos los países · servidor

- **Qué pasó:** un conductor de El Vigía con camión de mudanza aprobado (VE-ELV-000177) quedó sin recibir viajes en todos los servicios. La lectura automática dudó de la foto del cajón de carga (que es el interior de un camión), el robot abrió un pedido de «foto del interior», el plazo venció y el reloj le puso una pausa. Nadie del equipo había mirado nada. Richard: «no puede estar suspendida solo porque una foto no le gustó a la IA».
- **Causa real:** `vencerPedidos` pausaba todo pedido vencido sin mirar quién lo había abierto. Al publicar había 22 pedidos abiertos del robot, 14 de ellos pausando a su conductor.
- **Qué se hizo (`apps/servidor/src/pedidosReemplazo.ts`):**
  - `pideSinMirar`: el robot de verificación y el motor automático (la misma lista de `APRUEBAN_SIN_MIRAR`).
  - `vencerPedidos` ya no pausa los pedidos que abrió uno de ellos. Quedan abiertos: el conductor los ve «por corregir» y el equipo los ve «Pedido de nuevo».
  - `abrirPedido` no pausa en el momento si quien pide es el robot, aunque lo pida.
  - `levantarPausasDelRobot`: en cada vuelta del reloj (cada hora) levanta las pausas que nacieron de un pedido del robot, de a 25, una escritura cada una, y solo si encuentra alguna. El pedido no se cierra. Nadie toca la base a mano.
  - La tarea `pedidos_reemplazo_vencidos` declara esas escrituras (`rutas/operacion.ts`).
- **Los avisos dicen la verdad (devolución del revisor de calidad):** el recordatorio de cada tres días (`recordarLoPedido`, `documentosEsperando.ts`) solo dice «vuelves a trabajar apenas lo mandes» a quien tiene una pausa sin levantar o el plazo vencido de algo que pidió una persona. El aviso inicial de un pedido del robot ya no promete un plazo: dice «mientras tanto sigues trabajando» (`textoPedido`, `rutas/activacion.ts`).
- **Lo que no cambia:** lo que pide una persona del equipo o un Gerente sigue pausando al vencer su plazo, y «bloquear hasta que lo mande» sigue pausando en el momento (C-PEDIR-NO-QUITA-VERDE).
- **Prueba (vista en rojo: 3 fallaban sin el arreglo de la pausa y 2 sin el del recordatorio):** `apps/servidor/src/robotNoPausa.test.ts`.
- **Cómo comprobar:** en producción, por lectura, no debe quedar ningún bloqueo sin levantar unido a un pedido abierto cuyo autor sea el robot.
- **Qué NO tocar:** no quitar el filtro de autor de `vencerPedidos` ni sacar `levantarPausasDelRobot` del reloj. Si aparece otra cuenta automática que pida documentos, se suma a `APRUEBAN_SIN_MIRAR`.
- **Falta (no cerrado):** los botones del equipo para aprobar la foto pedida y quitar una pausa con motivo, y que el lector acepte el cajón o la cabina como interior de un camión. Van en el trabajo siguiente.
