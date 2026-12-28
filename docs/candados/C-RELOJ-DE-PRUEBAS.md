## C-RELOJ-DE-PRUEBAS · una prueba con horas no depende de la hora a la que corre (27 dic 2026, Gerencia) — todos los países · solo pruebas

- **Qué se rompió:** la prueba C-CAMILA-VISITANTE falló sola en la nube a las 00:00:49 UTC del 28 dic y frenó la verificación de otra rama. A cualquier otra hora pasaba.
- **Causa real:** la prueba envejecía los mensajes «diez minutos, pero sin salirse de hoy». En el primer minuto del día UTC eso no existe: quedaban a las 00:00:00, el freno por minuto los contaba como recién escritos y contestaba 429. El producto hacía lo correcto. La base de pruebas miraba siempre la hora del sistema, así que `vi.setSystemTime` no la movía.
- **Qué se hizo:** `pararRelojDeLaBase(base, instante)` en `apps/servidor/src/pruebas/d1.ts` para la hora de esa base (también en los valores por defecto de las tablas). La prueba corre siempre a mediodía, con el servidor y la base en la misma hora.
- **Cómo comprobar (vista en ROJO antes del arreglo):** con el reloj parado en las 00:00:49, la prueba vieja falla con el mismo error de la nube («toMatch expects to receive a string, but got undefined»). Quedan `camila.test.ts` y `pruebas/relojDePruebas.test.ts`.
- **Qué NO tocar:** no volver a recortar horas con «start of day» para quedarse en hoy; si una prueba necesita una hora, se para el reloj de las dos partes. `pararRelojDeLaBase` es solo para pruebas.
