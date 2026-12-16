## C-COLUMNA-NUEVA-MIGRADA y C-SEMAFORO-DICE-LA-CAUSA · el sitio de pruebas en 503 frenó todas las publicaciones (3 dic 2026, Gerencia) — todos los países

- **Qué pasó.** Desde las 10:17 UTC del 3 dic, el sitio de pruebas respondía 503 y el semáforo frenaba TODAS las publicaciones; producción quedó en 856ff60. Dos causas a la vez:
  1. **esquema: error.** El cambio de la lista de espera (b23fe90bd2) agregó `lista_espera.avisado_en` al CREATE de schema.sql pero NO a COLUMNAS. schema.sql no toca una tabla que ya existe: la columna no llegó a ninguna base (tampoco a producción), y al publicarse habría roto esa función en vivo.
  2. **saldo_clientes: error.** Tres usos del Saldo Divoox en revisión de una cuenta de PRUEBA de un guion (zz-mtve-c, 26 nov, cortado a medias) cumplieron 7 días: la salud los contó como revisiones olvidadas.
- **Qué se hizo.**
  - `['lista_espera', 'avisado_en', 'TEXT']` en COLUMNAS: se crea sola en las dos bases al arrancar.
  - Prueba nueva `esquemaColumnaNueva.test.ts`: compara schema.sql con las columnas que tenía producción el 3 dic (`esquemaBaseProduccion.json`). Toda columna nueva en una tabla que ya existía tiene que ir en COLUMNAS (rojo comprobado con avisado_en).
  - La revisión olvidada de una cuenta `es_prueba = 1` ya no frena la salud (no es dinero real). Las tres de pruebas se cerraron por la ruta del equipo (`POST /admin/saldo-clientes/revisiones/:op`, rechazar, nota) con una sesión temporal ya borrada.
  - **Alarma con causa:** `/datos/salud` trae `detalles` cuando una pieza está en rojo: `esquema` dice el error y qué columnas faltan; `saldo_clientes` dice los conteos (revisiones olvidadas, colgados, sin crédito, negativos, descuadre). Nada de personas ni secretos. `scripts/semaforo.sh` imprime cada pieza que no está bien y su detalle.
- **Cómo comprobar.** `curl https://staging.tumbite.com/datos/salud` → 200 y sin `detalles`. Con una pieza en rojo, el registro del semáforo dice el porqué.
- **Qué NO tocar.** No agregar a mano una columna en pruebas para «destrabar»: el semáforo dejaría pasar a producción una versión sin esa columna. La base de la prueba (`esquemaBaseProduccion.json`) solo se rehace leyendo producción, nunca a mano.
