## C-PLANILLA-GANANCIAS (2 nov 2026) — todos los países

- **Qué es:** «Exportar en planilla (CSV)» en Ganancias de Driver, como el estado de cuenta de Uber Driver: una fila por entrega del periodo elegido (hoy, semana o mes), compartida con la hoja del teléfono.
- **Cómo funciona:** `planillaGanancias` y `celdaCsv` en `packages/compartido/src/planillas.ts` (la misma celda segura que usan los informes del servidor). La app arma el texto con los pedidos que ya trae `/datos/repartidor/ganancias` y lo comparte con `Share.share`, sin librerías nuevas.
- **Prueba:** `packages/compartido/src/planillas.test.ts` (en rojo sin el archivo) y `apps/servidor/src/rutas/informes.test.ts` (celda segura).
- **Qué NO tocar:** la celda segura (evita que un nombre de restaurante que empiece con «=» se ejecute como fórmula).
