## C-REPLICA-UNA-LECTURA · la configuración de la central se lee una vez por minuto para todos los estados (1 ene 2027, antes de mudar Carabobo) — Venezuela · servidor

- **Qué se rompió:** Con 25 estados encendidos se habría leído 25 veces por minuto toda la configuración. No llegó a producción: los estados siguen apagados.
- **Causa real:** Cada réplica leía la central por su cuenta.
- **Qué se hizo:** `fotoDeLoGlobal` (`replicaGlobal.ts`), compartida en la vuelta del reloj y en la réplica al instante.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `estadoEscribeGlobal.test.ts` cuenta las lecturas.
- **Qué NO tocar:** La foto se toma DESPUÉS de la vuelta de la central.
