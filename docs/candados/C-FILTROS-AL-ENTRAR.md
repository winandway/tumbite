## C-FILTROS-AL-ENTRAR — las listas del panel arrancan siempre en «Todas las ciudades» (29 nov 2026, orden de Richard por Gerencia) — todos los países

- **Qué se rompió.** Al entrar a Repartidores, Clientes, Verificaciones y las demás listas con ciudad, el filtro arrancaba en la última ciudad elegida (o en «Sin ciudad»): el equipo veía una lista incompleta sin darse cuenta.
- **Causa real.** C-FILTROS-GUARDADOS guardaba TODOS los filtros por empleado, también la ciudad, el país y el estado donde vive.
- **Qué se hizo.** `usePreferencias` recibe `alEntrar` (claves que arrancan siempre en su valor de fábrica y nunca se guardan, ni en el navegador ni en el servidor). La ciudad (`zona`) y el lugar (`pais`, `region`) van en `alEntrar` en Repartidores y Clientes (`SuperFichas`), Verificaciones (`SuperKyc`), Pedidos en curso, Embudo del registro, Viajes fijos y Lista de espera por ciudad. «Sin ciudad» sigue como opción del filtro, pero no queda pegada. Lo demás (cuentas reales o de prueba, estado, orden) se sigue recordando.
- **Candados.** `filtrosGuardados.test.tsx` (C-FILTROS-AL-ENTRAR) y `SuperKyc.test.tsx` («cuentas se recuerda y la zona no»). Rojo comprobado quitando `alEntrar` de Verificaciones: la ciudad volvía a quedar elegida.
- **Qué NO tocar.** No volver a guardar la ciudad de una lista. Un enlace con `?zona=` (desde Ciudades) sigue mandando en esa visita, sin guardarse.
