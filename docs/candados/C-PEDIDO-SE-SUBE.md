## C-PEDIDO-SE-SUBE · lo que se le pide de nuevo a un conductor se sube en un toque desde el inicio, también con la app ya instalada, y quien quedó atrapado sale solo (26 dic 2026, Richard: «cuando a una persona se le pide un documento nuevamente, queda atascada y no puede subir el otro documento») — todos los países · servidor y Driver

- **Qué se rompió:** de los papeles y fotos del vehículo que se pedían otra vez, solo 4 de 25 llegaban; del seguro, 14 de 41; de la licencia, 19 de 19 (medición de Control en producción, 26 dic). Había 33 personas con algo pedido y 11 en pausa por no mandarlo.
- **Causa real (cada una vista en rojo):**
  1. El aviso de CUALQUIER pedido abría el asistente de la cédula, la cara y la licencia. Ahí no están las fotos del vehículo; el seguro sí, pero de último y solo con cámara.
  2. Con el vehículo aprobado, «qué te falta» no decía nada: el inicio no tenía ninguna tarjeta. Ni siquiera en pausa.
  3. Si la foto estaba «en revisión» cuando se pidió (así pide el robot), la fila decía «En revisión», sin botón. Si nunca llegó, no había fila.
  4. La pantalla de papeles del carro solo pinta la lista del país: el cajón de un camión, el equipo de frío y el permiso sanitario no estaban.
  5. Esa pantalla enseña el primer carro o moto, nunca uno de tres ruedas ni el segundo.
  6. El seguro subido por la pantalla del vehículo cerraba el pedido, pero el asistente lo seguía pidiendo.
- **Qué se hizo:**
  - `apps/servidor/src/pedidoSeSube.ts`: a qué vehículo va lo pedido (`vehiculoDelPedido`) y la tarjeta del inicio (`conLoPedido`, solo en `GET /datos/conductor/que-te-falta`). Usa las claves que la app publicada ya entiende (`vehiculo_rechazado`, `foto_vehiculo`) y suma `pedido`, que lee la app nueva. Sin pausa va con `noFrena` y después de lo que sí le impide trabajar; en pausa va de primera.
  - `docsConPedidos` (`rutas/servicios.ts`): con un pedido abierto la fila sale siempre por corregir, con su motivo; si nunca hubo foto, sale una fila para subirla. `GET /datos/conductor/papeles` suma esas filas a la lista del país, con su nombre.
  - `papelesConPedidos`: también lo que estaba en revisión (cédula, cara, licencia, seguro).
  - `datosDelPedido` (`pedidosReemplazo.ts`): el aviso de algo del vehículo o del seguro lleva `papeles_vehiculo`. La app ya instalada se queda en el inicio, con la tarjeta; la nueva abre la foto.
  - `mirarSiEsVehiculo`: la foto pedida nunca la frena la lectura automática; queda anotado lo que vio y la mira el equipo. El robot no vuelve a pedir lo que ya se pidió una vez (`yaPedidos`).
  - `vencerPedidos`: sin un vehículo que acepte documentos, el plazo no pausa a nadie.
  - **Destrabe** (`destrabePedidos.ts`, tarea del reloj `destrabe_pedidos`, cada hora): una sola vez por pedido y solo sobre los abiertos la primera vez que corrió (la fecha queda en `config`, `verificacion:destrabe_pedidos_corte`). Levanta la pausa por plazo vencido de lo del vehículo y el seguro, da el plazo completo otra vez, lo anota en la auditoría (`kyc.pedido_destrabado`) y manda UN aviso por persona, de día en su zona, por la app. No cierra el pedido, no aprueba nada, no toca la cédula, la cara, la licencia ni lo que el equipo marcó «bloquear hasta que lo mande».
- **Cómo comprobar (vista en ROJO antes del arreglo: 57 de 59):** `apps/servidor/src/pedidoSeSubeA.test.ts`, `…B…` y `…C…` (cada pieza por cada tipo de vehículo, con la foto aprobada, en revisión o sin haber llegado nunca, repitiendo lo que hace Driver 0.1.197 y 0.1.200), `pedidoSeSube.test.ts`, `destrabePedidos.test.ts` y una prueba en `fotoEsVehiculo.test.ts` y otra en `kycAuto.test.ts`. En producción, por lectura: `auditoria_admin` con acción `kyc.pedido_destrabado` (`"pausa":true` en lo de antes = pausa levantada) y `avisos_vencimiento` con `dias = -4` y `destrabe-aviso|…` (un aviso por persona).
- **Límites que se dicen de frente:** con la app instalada, si Driver ya estaba abierto en el inicio cuando llega el pedido, la tarjeta sale al cambiar de pestaña o al volver a abrirla. En un vehículo de tres ruedas, un scooter o el segundo carro, los papeles (no las fotos) abren «Mi vehículo», un toque más. La versión nueva de Driver quita los dos.
- **Qué NO tocar:**
  - No meter lo pedido dentro de `queTeFalta`: la leen el panel, la luz, el robot y los regalos, y un pedido abierto no le quita nada a quien puede trabajar (C-PEDIR-NO-QUITA-VERDE).
  - No mandar con tipo `papeles` el aviso de algo del vehículo: abre el asistente equivocado.
  - No cambiar las claves de la tarjeta sin mirar qué hace la app publicada con ellas: una clave desconocida no se pinta.
  - No borrar la fecha del destrabe en `config`: volvería a dar plazo a todos los pedidos abiertos.
