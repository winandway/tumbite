# C-PEDIDO-SE-CIERRA — lo pedido de nuevo se cierra por cualquier camino (25 dic 2026, todos los países)

**Qué se rompió.** El equipo le pide de nuevo un documento a un conductor («pedir de nuevo»). Ese pedido solo se cerraba cuando el conductor lo subía por el asistente de fotos o por los documentos del vehículo. Si subía la licencia desde su perfil, o la foto de su documento por la verificación de identidad, o si el equipo aprobaba el documento que ya estaba, el pedido seguía abierto. Al vencer el plazo, el reloj lo dejaba en pausa aunque ya había cumplido. Richard: «arregla las pantallas que no cierran el pedido».

**Causa real.** `cumplirPedidos` solo se llamaba desde tres rutas. Las demás subidas y las tres decisiones del equipo no pasaban por ahí.

**Qué se hizo.**

- `CUMPLE_PEDIDO` (`apps/servidor/src/pedidosReemplazo.ts`) ahora conoce también las licencias del perfil y la selfie de la verificación de identidad.
- Cierran el pedido al subir: `POST /conductor/papeles` y `subirPiezaKyc` (la foto que entra a revisión).
- Cierran el pedido al aprobar: `decidirPapelConductor`, `decidirDocumentoVehiculo`, `decidirKyc`, `decidirVehiculo` (el vehículo entero) y la foto de perfil nueva (`rutas/cambioFoto.ts`). Rechazar no cierra nada. Tampoco cierra nada una aprobación del robot de verificación, del motor automático de identidad ni la aprobación sola del vehículo (`cumplirPorAprobacion`, `APRUEBAN_SIN_MIRAR`): ni en la ruta ni en el reloj. La aprobación de una persona cierra el pedido aunque el documento sea anterior a él: es su decisión.
- Red de seguridad: `vencerPedidos` (el reloj de cada hora) llama primero a `cerrarPedidosCumplidos`, que cierra y levanta la pausa de los pedidos ya cumplidos que nadie cerró. Cubre los de antes de este arreglo salvo uno: quien mandó la cédula o la cara por la verificación de identidad vieja sigue hasta que el equipo apruebe su identidad o vuelva a subir la foto. Solo escribe cuando encuentra alguno.

**Cómo comprobar.** `npx vitest run apps/servidor/src/pedidoSeCierra.test.ts` (quince casos, más el de la foto de perfil en `rutas/cambioFotoPerfil.test.ts`; cinco se vieron en rojo antes del arreglo).

**Qué NO tocar.**

- Una ruta nueva por la que el conductor suba un documento llama a `cumplirPedidos` con el nombre de lo subido.
- `PEDIDO_YA_CUMPLIDO` es a propósito más estricta que «subió algo»: un envío de identidad sin decidir no cierra la cédula ni la cara, porque se dispara con cualquier foto. Tampoco cuenta la foto vieja que el sistema copia o relee con fecha de hoy: solo la subida por el asistente (`verificacion/…`) que no existía antes.
- Excepción conocida: con la identidad ya aprobada, la foto que llega por la verificación de identidad se guarda solo como evidencia y no entra a revisión; esa no cierra el pedido. Lo pedido se atiende por el asistente de fotos.
