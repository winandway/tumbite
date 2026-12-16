## C-CARRERA-MINIMA · Un precio fijo de la zona nunca baja del mínimo de la tarifa de su ciudad (12 dic 2026, Richard por Gerencia) — todos los países · servidor

- **Qué pidió Richard:** «mínimo $1 en Valencia para arrancar… se acaba eso de 0.60, 0.68».
- **Qué se encontró (solo lectura de producción, 12 dic):** en Valencia ninguna cotización ni oferta de Divoox bajó de un dólar. La moto más barata le cuesta 1,15 al pasajero y le muestra 1,00 al conductor; el carro, 2,88 y 2,50. Las carreras de 0,60 y 0,68 no salen de Divoox. El hueco que sí existía: un precio fijo de la zona (lista, tabulador del Gerente o encuesta) se cobraba tal cual, sin el mínimo de la tarifa; el tabulador acepta hasta la mitad de lo calculado, así que un sector de 1,30 podía quedar en 0,65.
- **Qué se hizo:** `conPrecioZona` (`apps/servidor/src/precioZona.ts`) recibe el mínimo de la tarifa y nunca devuelve menos, también con el tabulador exacto. `viajesPasajero.ts` le pasa `t.minimo`. Hoy ninguna ruta activa está por debajo del mínimo de su ciudad, así que nada cambia de precio.
- **Cómo comprobar:** `npx vitest run --project servidor apps/servidor/src/precioZona.test.ts` (bloque C-CARRERA-MINIMA). Visto en rojo sin el arreglo: «expected 60 to be 100».
- **Qué NO tocar:** no quitar el `minimo` de la llamada ni el `Math.max` del precio fijo.
