## C-PROMO-SIN-IPHONE · un aviso de regalo no suena en el iPhone de clientes (30 dic 2026, auditor de tiendas) — todos los países · servidor

- **Qué se rompió:** nada a la vista. El servidor mandaba al iPhone de clientes avisos que anuncian un regalo o que vence. Apple (4.5.4) los exige con permiso propio y cómo apagarlos dentro de la app.
- **Causa real:** todo aviso salía a todos los teléfonos de la persona, sin distinguir el que anuncia una promoción.
- **Qué se hizo:** `promocional: true` en el aviso. `notificar` no se lo manda al iPhone de clientes; queda en la campana. Android, la web, Driver y Merchant siguen igual. La recarga que la persona pagó y la devolución de un cargo que no correspondía (`esDevolucion`) sí suenan. No cambia saldos ni cobros.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/canalesAvisos.test.ts`.
- **Qué NO tocar:** un aviso nuevo de regalos al cliente lleva `promocional`. No se quita la marca sin un permiso y un interruptor en la app.
