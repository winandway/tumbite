## C-REPLICA-SIN-EQUIPO · un catálogo editado por el equipo llega igual a cada estado (18 dic 2026, hallado al probar C-MODO-VISITANTE) — Venezuela y todos · servidor

- **Qué se rompía:** cuando alguien del equipo editaba un servicio, una tarifa o la apertura de una ciudad, la réplica fallaba con «FOREIGN KEY constraint failed» y la tabla entera se quedaba vieja en el estado. Valencia habría quedado sin Moto ni tarifas al día.
- **Causa real:** los catálogos guardan quién los editó (`actualizado_por`, `creada_por`…), una persona del equipo que vive solo en la central.
- **Qué se hizo:** `replicarGlobales` (`replicaGlobal.ts`) no copia la columna opcional de quién lo hizo. Cualquier otra referencia a algo que no es catálogo (por ejemplo, una política de UNA empresa) hace esperar la fila hasta que eso exista en el estado: nunca llega como si fuera general. Si mirar falla, queda en el registro y la vuelta siguiente lo reintenta.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/replicaGlobal.test.ts`. En ROJO: `expected 'Viajes rápidos en moto.' to be 'Moto editada'`.
- **Qué NO tocar:** nunca se copian personas del equipo a un estado para que la réplica pase.
