## C-GERENTE-POR-VIAJE · la parte del Gerente de Zona guardada viaje por viaje, cuadrando al centavo con la semana (2 dic 2026, Richard por Gerencia) — todos los países

- **Qué pasó.** La parte del Gerente se liquidaba por semana sobre el total de comisiones de su equipo, sin rastro por viaje: no había métricas por viaje.
- **Qué se hizo.** Al liquidar la semana (`liquidarSemana`), además de la fila de `gerente_liquidaciones`, se guarda en `gerente_partes_viaje` la parte de cada comisión de esa semana: el mismo `monto_equipo` (porcentaje del total, redondeado hacia abajo, como siempre) repartido en proporción a cada comisión, con los centavos sueltos a las de mayor fracción (`repartirParte`). La suma por liquidación es EXACTAMENTE la liquidación. Se decidió una tabla propia y no una línea del libro: es un rastro, no dinero que se mueve, y el libro cuenta saldos y conciliación; y repartir al cerrar la semana es la única forma de cuadrar al centavo, porque la liquidación redondea sobre el total y no viaje por viaje.
- **Qué NO cambia.** Cuánto gana nadie: la liquidación se calcula igual que antes.
- **Candado.** `gerentesZona.test.ts`, «C-GERENTE-POR-VIAJE» (cuadre al centavo; rojo comprobado sin guardar las partes).
- **Qué NO tocar.** No mover el bloque C-EQUIPO-GERENTE-DIRECTO del final de `schema.sql` (su prueba lo lee como el último bloque).
