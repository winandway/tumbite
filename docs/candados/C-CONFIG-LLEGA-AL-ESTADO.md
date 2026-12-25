## C-CONFIG-LLEGA-AL-ESTADO · la configuración del equipo llega a la base de cada estado (24 dic 2026, revisión de la arquitectura por estado) — Venezuela · servidor

- **Qué se rompió:** ocho tablas de configuración no viajaban a los estados: tarifa de madrugada, política de cancelación, premios por puntos, promoción de puntos por espera, programa de clientes del conductor, ajustes del modo regreso, preguntas aprobadas de Camila y cuentas de revisión de tiendas. Un estado mudado habría cobrado sin la tarifa de madrugada y liberado toda cancelación sin cargo.
- **Causa real:** no estaban en `TABLAS_GLOBALES` ni tenían dueño, así que sus filas se quedaban solo en la central, mientras las rutas del estado las leen de su propia base.
- **Qué se hizo:** las ocho entran en `TABLAS_GLOBALES` (`apps/servidor/src/mudanza.ts`); la réplica las copia en cada vuelta y al instante cuando el equipo guarda.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/configLlegaAlEstado.test.ts`. Sin el arreglo la base del estado devolvía cero filas.
- **Qué NO tocar:** estas tablas se editan solo en la central. Quedan por resolver, anotadas en `docs/ARQUITECTURA-INTERNACIONAL-24DIC.md`, las tablas con datos de personas que hoy no viajan con su cuenta y los contadores que deben consultarse siempre en la central.
