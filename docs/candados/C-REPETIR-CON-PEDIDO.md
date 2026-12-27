## C-REPETIR-CON-PEDIDO · una foto «por repetir» siempre tiene su pedido abierto (27 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompió:** doce personas con el seguro «por repetir» y ningún pedido abierto, la más vieja del 14 de diciembre (medición de Control en producción, 27 dic). Recibieron el aviso del primer momento y ninguno más: el recordatorio y la tarjeta del vehículo salen del pedido abierto. El equipo solo las ve si entra a «Esperando al conductor».
- **Causa real (vista en rojo con la subida de verdad):** al subir la foto, la revisión automática la mira en la misma petición. Si no sirve, abre su pedido; y un paso después la subida cerraba «lo que esta foto cumple», incluido ese pedido recién abierto. C-ESPERANDO-AL-CONDUCTOR ya lo había anotado el 18 de diciembre como «pendiente aparte» y nadie lo retomó. Lo que se pide desde el expediente tampoco dejaba pedido abierto.
- **Qué se hizo:**
  - `subirFotoDePaso` lee los pedidos abiertos ANTES de la revisión automática (`pedidosPorCumplir`) y cierra solo esos. En la subida que hace el Gerente se quitó el segundo cierre, que hacía lo mismo.
  - Lo pedido desde el expediente abre su pedido a nombre del robot, para que no pause a nadie (C-ROBOT-NO-PAUSA). Si ya había uno abierto manda ese: puede llevar una pausa del equipo.
  - El reloj (`reponerPedidos`, dentro de `destrabe_pedidos`, cada hora) abre el pedido de toda foto «por repetir» que no lo tenga y a la que no le llegó nada después. Así salen las doce, sin escribir a mano en la base. No pausa, no avisa en el momento y deja auditoría (`kyc.pedido_repuesto`). A los dos días empieza el recordatorio de siempre, cada tres días durante un mes.
- **Cómo comprobar:** `apps/servidor/src/fotoPorRepetirConPedido.test.ts`.
- **Límites:** pasado el mes de recordatorios nadie del equipo recibe un aviso; esa persona sigue en «Esperando al conductor». El reverso pedido solo no se repone. La consulta recorre la tabla de fotos una vez por hora.
- **Qué NO tocar:** no volver a cerrar pedidos después de la revisión automática sin la lista de los que ya estaban; no reponer a nombre de una persona (pausaría al vencer).
