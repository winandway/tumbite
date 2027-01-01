## C-RELOJ-CENTRAL-O-ESTADO · cada tarea del reloj dice si corre una vez o en cada estado (1 ene 2027, antes de mudar Carabobo) — todos los países · servidor

- **Qué se rompió:** La tasa del día, las plantillas y la página de estado se habrían repetido en cada estado encendido. No llegó a producción: los estados siguen apagados.
- **Causa real:** El reloj corría todas sus tareas en todas las bases.
- **Qué se hizo:** `relojPorBase.ts`: dos listas; `correrRelojUnaVez` salta en un estado las que son solo de la central.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `relojPorBase.test.ts`; una tarea nueva sin lista lo pone en rojo.
- **Qué NO tocar:** Lo de las cuentas y los viajes corre siempre en cada base.
