## C-BORRADO-DIRECCIONES: al borrar la cuenta se van las direcciones guardadas y las fotos de la puerta (15 nov 2026, encargo de Gerencia por orden de Richard) — todos los países

- **Qué estaba roto:** «Borrar mi cuenta» dejaba en la base las filas de `direcciones_cliente` (la casa de la persona, sus indicaciones y su punto en el mapa). La política de privacidad y la página de borrar la cuenta prometían lo contrario (Apple 5.1.1(v)).
- **Causa:** `apps/servidor/src/borrarCuenta.ts` no tenía ningún borrado de esa tabla.
- **Arreglo:** en la misma pieza única del borrado (la usan la app y el superadmin) se borran `direcciones_fotos` y `direcciones_cliente` de la persona, se quita `direccion_id` de sus pedidos y se vacía su carpeta privada `puertas/<usuario>/` del almacén.
- **Candado:** `apps/servidor/src/borradoDirecciones.test.ts`, comprobado en rojo antes del arreglo (quedaba una dirección). Commit f61a8afa5.
- **No tocar:** el borrado sigue siendo una sola pieza; nadie más repite sus instrucciones.
