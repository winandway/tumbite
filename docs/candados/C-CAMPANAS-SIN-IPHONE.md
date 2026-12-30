## C-CAMPANAS-SIN-IPHONE · una campaña para clientes no llega a iPhone (30 dic 2026, tesorero y auditor de tiendas) — todos los países · servidor

- **Qué se rompió:** nada a la vista. Las campañas del panel («Fin de semana», «Cliente que no ha vuelto») salían también a los iPhone de clientes. Apple (4.5.4) pide permiso propio y cómo apagarlas.
- **Causa real:** el envío elegía los teléfonos por cuenta y app, sin mirar la plataforma.
- **Qué se hizo:** la lista de destinatarios y el alcance dejan fuera los iPhone cuando el público es clientes. Android y los conductores siguen igual.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/marketingSinIphone.test.ts`.
- **Qué NO tocar:** no se vuelve a incluir el iPhone sin un permiso propio y un interruptor en la app. Los avisos de regalos van en C-PROMO-SIN-IPHONE.
