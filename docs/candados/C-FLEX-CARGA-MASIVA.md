## C-FLEX-CARGA-MASIVA · La importación por CSV acepta 5.000 filas y se reanuda por tandas (21 dic 2026, importadora de China) — todos los países · servidor y panel

- **Qué faltaba:** el tope era de 500 filas; una importadora carga miles de paquetes por contenedor.
- **Qué se hizo:** `apps/servidor/src/flex/importacion.ts`: `LIMITE_FILAS_DEFECTO = 5_000`, CSV hasta 6 MB, filas guardadas de 200 en 200 con `json_each` (una sentencia por tanda, no una por fila). Confirmar sigue creando por tandas y se vuelve a llamar hasta `terminada`; el panel (`Importar`) lo hace solo con barra de progreso y botón «Seguir» si se corta.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `flex/flex.test.ts` («carga masiva…»: 1.200 filas, 12 vueltas), que con el código viejo daba 413.
- **Qué NO tocar:** no volver a insertar fila por fila en la previsualización (D1 se queda sin tiempo); no subir el tope sin medir la tanda de confirmar.
