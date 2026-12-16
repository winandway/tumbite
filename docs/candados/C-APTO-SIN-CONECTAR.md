## C-APTO-SIN-CONECTAR · Desconectarse no es «le falta un requisito del equipo» (1 dic 2026, Richard por Gerencia, conductor real de Guayana) — todos los países

- **Qué pasó.** Un conductor de Guayana tenía todo aprobado. El panel decía «Todavía no puede trabajar. Le falta: aprobar un requisito de su servicio (el equipo)». Richard aprobó su licencia y el aviso siguió.
- **Causa real.** El panel decide si un conductor «puede trabajar» con la vista del reparto `conductores_elegibles`, quitándole solo `conectado` (`sqlAptos`). Pero la vista también exige `preferencias_servicio.activa = 1`. Desde los servicios «al momento» (16 nov 2026), esa preferencia ES estar conectado a ese servicio: desconectarse la pone en 0. Quien se desconectaba de todo salía «no apto», y la barra culpaba a «un requisito del equipo».
- **Qué se hizo.** `sqlAptos` quita también esa línea (constante `PREFERENCIA`, con el mismo guardia de forma que `conectado`). El canario de aprobados no elegibles ya no da «servicio_apagado».
- **Cuántos.** En producción, ese día, solo ese conductor. No hubo que corregir datos: la regla nueva lo calcula bien para todos.
- **Candado.** `activacion.test.ts`, «desconectado de todos sus servicios…», y `aprobadosNoElegibles.test.ts`, «desconectado de sus servicios…». Las dos se comprobaron en rojo con la consulta vieja.
- **El regalo de arranque no cambia.** `listoSinSaldo`, que decide el regalo, sigue mirando los servicios que tiene encendidos, igual que antes (es dinero: no se cambia sin orden). Lo cuida `regaloEspera.test.ts`.
- **Qué NO tocar.** «Apto» pregunta qué le daría el reparto con solo conectarse. No vuelvas a ponerle condiciones que el propio conductor cambia al conectarse.
