## C-FLEX-RETENCION · Nada sensible se borra sin una política aprobada

- Qué: `limpiarFlex` (`flex/automatizacion.ts`): simulación y ejecución; categorías técnicas aprobadas de fábrica; `ubicacion` y `pruebas` solo con política aprobada por una persona (`flex_retencion.aprobada = 1`); de las pruebas se borra el archivo y la fila queda con `purgada_en`; nunca una prueba de una incidencia abierta; ejecutar a mano exige simulación de la última hora; solo superadmin.
- Candado: `flexFase3.test.ts` (bloque «retención»), comprobado en rojo quitando `pol.aprobada`.
