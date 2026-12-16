## C-REGALO-HEREDADO · Un regalo ya acreditado en el saldo con la versión vieja no se cobra dos veces (18 nov 2026) — todos los países

- **Qué pasaba:** la primera versión de `cerrarRegalo` (17 nov, commit 057b358bd2) acreditaba el regalo directo en el saldo prepago (libro, concepto `regalo_divoox`, referencia `regalo-divoox:<uso>`). La versión actual lo acredita en ganancias (`movimientos`). Un uso cobrado con la vieja contaba igual como «por cobrar» y, si el conductor tenía otras ganancias, `regalosASaldo` lo habría acreditado otra vez.
- **Cómo quedó:** el fragmento `SIN_HEREDADOS` (`regalosDivoox.ts`) excluye esos usos de `porCobrarRegalos`, de `liquidacionConductores` (y por eso del pago móvil) y de la condición de `regalosASaldo`.
- **Prueba (vista en rojo):** `rutas/saldoConductores.test.ts`, «C-REGALO-HEREDADO», con una fila heredada.
- **En producción el 18 nov:** cero usos cobrados; no había ninguna fila heredada. El candado es por si aparece una en pruebas o en una copia restaurada.
- **No tocar:** no quitar `SIN_HEREDADOS` de ninguna de las tres consultas.
