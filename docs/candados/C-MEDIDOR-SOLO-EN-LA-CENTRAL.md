## C-MEDIDOR-SOLO-EN-LA-CENTRAL · el medidor de bases mide solo en la vuelta del reloj de la central (25 dic 2026, Richard: pendientes antes del primer corte) — Venezuela · servidor

- **Qué se rompió:** nada en producción (ningún estado atiende todavía desde su base). El reloj corre en cada base y el medidor mide todas las bases en cada vuelta: con los estados encendidos habría medido veintiséis veces lo mismo y guardado una historia aparte en cada estado, con su aviso repetido.
- **Qué se hizo:** `vueltaMedidor` y `cuentasMedidor` no hacen nada si la base de la vuelta no es la central.
- **Cómo comprobar (vista en ROJO antes):** `apps/servidor/src/medidorSoloEnLaCentral.test.ts`.
- **Qué NO tocar:** la historia y los avisos del medidor viven en la central.
