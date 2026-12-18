## C-VIAJE-EN-SU-ESTADO · el viaje y el pedido viven en el estado donde EMPIEZAN (16 dic 2026, plan territorial V4.1 aprobado por Richard, por Gerencia) — Venezuela · servidor

- **Qué se rompía:** con los estados encendidos, una petición la atiende la base de la cuenta. Un pasajero de Carabobo que cotiza un viaje en Maracay dejaría su viaje en la base de Carabobo. Los conductores de Aragua viven en la base de Aragua y nunca lo verían: el viaje quedaría esperando sin que nadie lo tome. Lo mismo con un pedido a un local de otro estado.
- **Causa real:** todavía no existe el «modo visitante». Ese modo pondría una ficha corta del pasajero en la base del estado donde pide.
- **Qué se hizo:**
  - `exigirOperacionEnSuEstado` en `celdas.ts`, llamado al cotizar un viaje, al pedirlo y al hacer un pedido de comida.
  - Si la zona donde empieza la operación cae en otro estado, y alguno de los dos tiene su base encendida, se responde 409 con un aviso claro: «Esa dirección está en otro estado. Por ahora los viajes y pedidos se piden en el estado de tu cuenta.» También va en inglés.
  - Con todos los estados apagados no cambia nada.
  - Entre dos estados que siguen en la central tampoco cambia nada.
  - El conductor recoge en su estado y puede dejar al pasajero en otro: el destino no cuenta, solo dónde empieza.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/territorios.test.ts` (bloque C-VIAJE-EN-SU-ESTADO).
  - En ROJO: con el candado desactivado fallan dos pruebas, porque el viaje de Maracay desde Carabobo pasa.
- **Qué NO tocar:**
  - No se quita el aviso hasta que exista el modo visitante, con su ficha corta en la base de destino y el cobro sin cruzar bases.
  - El estado de la operación sale de la zona donde empieza (el catálogo oficial), nunca del teléfono.
- **Actualización (18 dic 2026, C-MODO-VISITANTE):** el modo visitante ya existe, así que el aviso 409 «fuera_de_su_estado» se retiró. La entrada lleva la cuenta a la base del lugar antes de atender, y `exigirOperacionEnSuEstado` quedó como red de último recurso: si la cuenta no alcanzó a mudarse, pide reintentar (503 «cuenta_en_camino»). El viaje sigue naciendo SIEMPRE en el estado donde empieza.
