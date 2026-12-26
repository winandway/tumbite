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

### C-SEMAFORO-DICE-LA-CAUSA, ampliado (26 dic 2026, Gerencia: «que un dato de pruebas no vuelva a frenar una publicación sin decir cuál fue») — todos los países

- **Qué pasó.** La publicación de main se frenó con `viajes: error` y la salud no decía por qué: `detalles` solo cubría el esquema, el saldo de clientes, los avisos y la lectura de fotos. Hubo que leer la base a mano para dar con un viaje de prueba (C-SALUD-VIAJES-EN-REVISION).
- **Qué se hizo.** `apps/servidor/src/saludCausas.ts` (`causasDeSalud`): por cada pieza que YA dio «error», `detalles.<pieza>` dice qué cuenta falló, cuántas son y hasta tres ejemplos. El semáforo ya lo imprime.
  - `viajes`: `reservasColgadas` (viaje y hora), `deudasCobradasSinFecha` (id de la deuda), `tarifasSinComision` (zona, servicio y moneda).
  - `cobros`, `dinero`, `pagoComida`, `regalos`, `exclusividad`, `retiros`, `reservasColgadas`, `tarifas`, `disputas`, `comisionComercios` y `relojHorarias` (el nombre de la tarea).
  - Si falta un disparador de la base, su nombre: además de `exclusividad` y `retiros`, en `servicios`, `transiciones`, `agentes` y `retirosPagoMovil`.
  - Si al volver a mirar no hay nada, lo dice con una nota: se arregló en ese momento o la consulta de la pieza falló.
  - `retiros` además dice `conciliacionSinCuadrar`, con la hora de la última conciliación.
- **Una sola condición.** La pieza y su causa usan la misma lista (`saludViajesSql.ts`, `SQL_PAGOS_COMIDA_ATASCADOS`, `SQL_RESERVAS_SIN_ARREGLAR`, `SQL_ENCENDIDOS_SIN_TARIFA`). En `viajes` eso incluye las dos condiciones de C-SALUD-VIAJES-EN-REVISION (el cobro que espera al equipo y el que el equipo rechazó). Excepción: `regalos` y `disputas` repiten la suya en `saludCausas.ts`; si cambia en `saludRegalos` o `saludDisputas`, cambia ahí también.
- **Cómo comprobar (vista en ROJO).** `npx vitest run --coverage=false apps/servidor/src/saludCausas.test.ts`. Rojo visto en la nube (verify 51987459016) con la condición de `causasDeSalud` al revés: fallan las de cada detalle, la de «en verde no hace ninguna consulta de más» y el tope de C-LECTURAS-SALUD (2.611 filas de 1.631).
- **Qué NO tocar.** La salud es PÚBLICA: nunca un nombre, teléfono, correo, monto, código de cupón ni id de persona (una ocupación se identifica por el conductor: solo se dice cuántas). La causa no decide ok o error. No buscarla en verde (C-LECTURAS-SALUD). El comentario `causa de la salud` va DESPUÉS del SELECT: delante, el medidor de lecturas no ve la consulta.
- **Queda aparte.** Las piezas que todavía no dicen su causa están en `FILA.md`.
