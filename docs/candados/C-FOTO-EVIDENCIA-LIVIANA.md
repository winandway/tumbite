## C-FOTO-EVIDENCIA-LIVIANA y C-FOTOS-AL-COMERCIO · Fotos que suben rápido y el restaurante ve las dos (15 nov 2026) — todos los países

- **Qué pasaba:** en la prueba de Novi la foto en el restaurante tardaba mucho en subir, y la app del restaurante se quedó en «Recogido / En camino» sin ver ninguna foto de la entrega.
- **Causa real:** el Driver subía la foto de la cámara en tamaño completo (cerca de 1 MB o más) y pedía la ubicación después de tomarla. El restaurante solo veía la foto de la recogida mientras el pedido estaba «listo»; la de la entrega no se mostraba nunca.
- **Qué se hizo:**
  - `achicarFotoEvidencia` y `FOTO_EVIDENCIA` (1280 px, JPEG 0,6) en `packages/movil/src/fotoLiviana.ts`, con `expo-image-manipulator` en el Driver. Se usa en `tomarFoto` y la foto del chat (`Inicio.tsx`), en las dos fotos de Envíos (`ViajeActivo.tsx`) y en la prueba de entrega de Flex (`MiRuta.tsx`). Si achicar falla, se sube la original. La ubicación se pide mientras la cámara está abierta. La foto de la recogida también entra en la cola sin señal y se reintenta sola.
  - `FotosDelPedido` en el celular (`packages/movil/src/FotosDelPedido.tsx`) y en el panel (`apps/panel/src/panel/FotosDelPedido.tsx`): «Al recoger» y «Al entregar», que se abren en grande, en el detalle del pedido en camino o entregado. La app del restaurante dice «Entregado al cliente».
- **Medida:** dos fotos reales de 12 megapíxeles bajan de 786 y 969 KB a 137 y 192 KB (ficha `docs/investigaciones-rea/2026-11-15-cerrar-entrega-deslizar.md`).
- **Cómo se comprueba:** `apps/servidor/src/fotosAlComercio.test.ts` (5 pruebas, comprobadas en rojo sin el cambio) y el recorrido del navegador: la app y el panel del restaurante ven el pedido entregado con sus dos fotos y la abren en grande.
- **No tocar:** no subir fotos de prueba en tamaño completo; no duplicar la foto en el almacén para el restaurante (se sirve la misma por `/datos/pedidos/:id/evidencia/:tipo`).
