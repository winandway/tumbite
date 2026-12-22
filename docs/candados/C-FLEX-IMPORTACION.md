## C-FLEX-IMPORTACION · CSV en dos pasos, reanudable, sin cruzar empresas

- Qué: previsualizar valida columnas y filas, marca duplicados (en la hoja y contra `envios_referencia_unica`), guarda las filas con su error y no vuelve a previsualizar la misma hoja (`huella`). Confirmar crea solo las válidas pendientes, 100 por llamada en lotes de 10 sentencias por fila (D1), y se puede volver a llamar hasta `terminada`. Tope de filas: 5.000 desde el 21 dic 2026 (`FLEX_IMPORTACION_MAX`; ver C-FLEX-CARGA-MASIVA).
- Candado: `flex.test.ts` («previsualiza con errores por fila…», «rechaza una hoja…»).
