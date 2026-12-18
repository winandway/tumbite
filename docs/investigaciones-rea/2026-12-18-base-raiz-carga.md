# C-BASE-CARGA · por qué se caía la base y qué se arregló (18 dic 2026) — todos los países

Orden de Richard por Gerencia: «Tenemos tres días con las bases de datos cayéndose cada rato… ¿cómo hacemos que esto se solucione para siempre?». Evidencia: [DOC] código de Driver y del servidor; [OBS] SELECT en producción (solo lectura); prueba de carga contra la vista previa de la rama.

## La causa, medida

- No son las filas: ninguna ruta del arranque lee más de 370 filas en producción (repetidas una por una, solo lectura, con un conductor real de El Vigía). Son las LLAMADAS a la base.
- Abrir Driver dispara unas 39 peticiones en 5 segundos (código de la app, estático) y esas peticiones hacen unas 180 llamadas a la base, casi todas una detrás de otra.
- Línea de base a las 01:30 UTC: 107 conductores conectados. La sesión de escala midió el techo de una base en unas 280 a 480 llamadas por segundo; con 107 conectados ya estamos cerca.
- La prueba de timbre no despertó a 130 teléfonos: según `dispositivos.visto_en`, unos 20 abrieron o volvieron a la app en el primer minuto de cada tanda (12 y 8 en 01:21–01:22; 11 en 01:34). 20 teléfonos × 180 llamadas = unas 3.600 llamadas en pocos segundos, más de 300 por segundo encima de la carga normal: la base rechaza durante 30 a 40 s y los errores caen en TODAS las rutas (también la web y el panel), por eso la lista de rutas que fallan es solo la víctima.
- La ruta más cara del arranque es el saldo prepago: 20 llamadas, y ESCRIBE en cada GET (un INSERT OR IGNORE en `libro`).

## Tabla por ruta (llamadas medidas en local con el código de main; filas reales en producción)

| Ruta                                               | Llamadas a la base | Consultas | Filas leídas en producción (un conductor real de El Vigía) |
| -------------------------------------------------- | ------------------ | --------- | ---------------------------------------------------------- |
| GET /datos/repartidor/saldo-prepago                | 20                 | 20        | 368                                                        |
| POST /datos/repartidor/ubicacion                   | 4                  | 5         | 6                                                          |
| GET /datos/cuentas/yo/regalo                       | 9                  | 11        | 18                                                         |
| GET /datos/billetera                               | 7                  | 7         | 4                                                          |
| GET /datos/repartidor/avisos                       | 11                 | 11        | 78                                                         |
| GET /datos/conductor/que-te-falta                  | 14                 | 18        | 139                                                        |
| GET /datos/repartidor/demanda                      | 1                  | 1         | 0                                                          |
| GET /datos/conductor/panel-servicios               | 3                  | 16        | 90                                                         |
| GET /datos/repartidor/flota                        | 4                  | 4         | 3                                                          |
| GET /datos/repartidor/estado                       | 3                  | 11        | 7                                                          |
| POST /datos/cuentas/dispositivo                    | 2                  | 2         | 0                                                          |
| GET /datos/conductor/fundador                      | 4                  | 4         | 6                                                          |
| GET /datos/repartidor/mi-gerente                   | 7                  | 7         | 18                                                         |
| GET /datos/repartidor/clientes                     | 8                  | 8         | 7                                                          |
| GET /datos/repartidor/ofertas                      | 3                  | 5         | 7                                                          |
| GET /datos/conductor/operaciones/actual            | 2                  | 3         | 0                                                          |
| GET /datos/conductor/operaciones/ofertas           | 2                  | 4         | 25                                                         |
| GET /datos/v1/flex/conductor/rutas                 | 2                  | 2         | 1                                                          |
| GET /datos/anuncios-internos?app=driver            | 1                  | 1         | 0                                                          |
| GET /datos/cuentas/yo                              | 2                  | 2         | 1                                                          |
| GET /datos/conductor/verificacion                  | 11                 | 11        | 39                                                         |
| GET /datos/repartidor/ganancias                    | 3                  | 3         | 1                                                          |
| GET /datos/pregunta-corta?app=driver               | 1                  | 2         | —                                                          |
| GET /datos/cuentas/telefono                        | 2                  | 2         | —                                                          |
| GET /datos/version-app/repartidor                  | 2                  | 2         | —                                                          |
| GET /datos/conductor/mediciones                    | 2                  | 5         | —                                                          |
| GET /datos/repartidor/llamados                     | 2                  | 2         | —                                                          |
| GET /datos/repartidor/accesibilidad                | 2                  | 2         | —                                                          |
| GET /datos/conductor/verificacion?opcionales=1     | 11                 | 11        | —                                                          |
| GET /datos/v1/flex/conductor/invitaciones          | 3                  | 3         | —                                                          |
| GET /datos/cuentas/perfil                          | 2                  | 2         | —                                                          |
| GET /datos/banners?lugar=promociones&app=conductor | 1                  | 1         | —                                                          |
| GET /datos/repartidor/destino                      | 4                  | 4         | —                                                          |
| GET /datos/cuentas/lugar                           | 5                  | 5         | —                                                          |
| GET /datos/cuentas/pais-sugerido                   | 1                  | 1         | —                                                          |
| GET /datos/cuentas/grupo-zona                      | 5                  | 5         | —                                                          |
| GET /datos/repartidor/regreso                      | 5                  | 5         | —                                                          |
| POST /datos/conductor/zona-por-ubicacion           | 9                  | 9         | —                                                          |

## Después del arreglo (llamadas a la base, misma prueba en local)

- Las 24 rutas del arranque (ahora 26, con la puerta del celular y los anuncios), sueltas: 117 llamadas. Juntas en `/datos/conductor/arranque`: 10 llamadas (lotes de lecturas).
- Saldo prepago: de 20 a 7. Campana (avisos): de 11 a 3. Tu verificación: de 11 a 4.
- La consulta de alertas de regalo del saldo: de 317 filas a las del conductor (índice `alertas_regalo_conductor`).
- Avisos masivos: como mucho 30 conductores despertados por minuto.

## Prueba de carga (vista previa de la rama, nunca producción; 18 dic 2026)

Guion `scripts/escala/carga-arranque.mjs` contra la vista previa de esta rama, con su propia base D1 y
1.000 conductores sembrados. «Viejo» imita el Driver de las tiendas (39 peticiones en tres tandas, cada
lectura repetida una vez si la base está ocupada). «Nuevo» imita el Driver de esta rama (arranque único,
pausa del teléfono entero que se duplica, tres rondas del arranque y lo que falta junto en un arranque más).
«Datos en pantalla con error» = de todo lo que las pantallas de Inicio necesitan al abrir, lo que terminó en
error después de los reintentos.

| Caso                          | Peticiones viejo → nuevo | Datos con error viejo → nuevo | Apertura p95 viejo → nuevo |
| ----------------------------- | ------------------------ | ----------------------------- | -------------------------- |
| 20 en el mismo segundo        | 800 → 200                | 0 → 0                         | 6,4 s → 2,3 s              |
| 40 en el mismo segundo        | 1.849 → 400              | 17 de 1.600 → 0               | 17 s → 4,5 s               |
| 80 en el mismo segundo        | 4.589 → 800              | 593 de 3.200 → 6              | 30 s → 10 s                |
| 300 en el mismo segundo       | 22.167 → 5.311           | 9.367 de 12.000 → 2.701       | 34 s → 60 s                |
| 1.000 en el mismo segundo     | 75.258 → 20.074          | 36.416 de 40.000 → 22.468     | 38 s → 88 s                |
| 300 repartidos en un minuto   | 18.827 → 3.005           | 4.884 de 12.000 → **0**       | 37 s → 2,0 s               |
| 1.000 repartidos en un minuto | 75.840 → 19.013          | 34.109 de 40.000 → 18.298     | 30 s → 76 s                |

Lectura:

- El incidente real fue de unas 20 aperturas por minuto encima de unos 107 conductores conectados. Con el
  Driver nuevo una base aguanta limpia unas 300 aperturas por minuto y 80 en el mismo segundo (antes se
  rompía con unas 40 a la vez y con 300 por minuto perdía cuatro de cada diez datos).
- Mil en el mismo segundo, o mil en un minuto, NO caben en una sola base D1 con ningún arreglo de la app:
  son unas 100 lecturas por apertura y la base procesa unas pocas centenas por segundo. Con el Driver nuevo
  el teléfono espera en vez de insistir (la apertura tarda más, pero la base no se hunde para los demás).
- El camino para mil es repartir la carga en varias bases: las bases por estado (decisión de Richard del
  16 dic, celda = estado, ya programadas y apagadas). Cuatro bases dan unas 1.200 aperturas por minuto
  limpias si la gente se reparte entre los estados.
- Las 25 bases por estado YA EXISTEN en pruebas y en producción (las creó YaPanel; corrección de Gerencia
  del 18 dic). Mover Carabobo y los demás estados es trabajo de la sesión «Bases por estado V4», no de
  Richard. Plan completo: `docs/investigaciones-rea/2026-12-16-plan-por-estado.md`.

## Pendiente de medir aparte

- «Lo que te falta» (14 llamadas) sigue secuencial para las apps viejas; dentro del arranque ya sale en lotes.

## La hora obligatoria (18 dic 2026, vista previa con su propia base, commit f289786)

300 conductores conectados en una sola base durante 60 minutos, 5 de cada 100 con la versión vieja
(Android 0.1.115, sin pregunta corta), todos abriendo Driver en el primer minuto y volviendo a abrirla
cada 10 a 20 minutos. Copia fría al empezar.

| Medida                                  | Versión nueva   | Versión vieja |
| --------------------------------------- | --------------- | ------------- |
| Peticiones (por segundo)                | 172.503 (47,9)  | 77.518 (21,5) |
| Saturaciones de primer nivel            | 1.718           | 679           |
| Saturaciones dentro del arranque        | 16.628          | —             |
| Peticiones perdidas tras los reintentos | 0               | 0             |
| Otros errores del servidor              | 2               | 0             |
| Latencia p50 / p95                      | 107 / 587 ms    | 176 / 594 ms  |
| Arranque esencial p50 / p95             | 362 ms / 16,5 s | —             |

- Casi todo es la ola de apertura en frío: en los minutos 1 y 2, 300 aperturas en un minuto sumaron unas
  13.400 de las 18.346 saturaciones. Es el techo medido de una base (unas 300 aperturas por minuto).
- Después, golpes chicos: minuto 7–8 y 12–13 (al soltar la calma de 10 minutos), 23, 46, 51–52 y 58.
  De ahí salió la «recaída» (la calma siguiente dura el doble, hasta una hora), commit 63eea35.
- Criterios del plan V4: cero saturaciones, menos de 0,1 % de errores y arranque p95 de 1,5 s. **No se
  cumplen** con 300 en una sola base y la ola fría de apertura: errores 1 % (ninguna petición perdida,
  todas salieron tras el reintento) y p95 del arranque 16,5 s, por la ola del primer minuto.
- Lo que sí se cumple: con la copia caliente, la carga de fondo de 300 teléfonos cabe en una base, y
  la versión vieja dejó de saturar sola.

## La ola en frío, cinco minutos (18 dic 2026, vista previa con su propia base)

300 conductores conectados, 5 de cada 100 con la versión vieja, todos abriendo Driver en el primer
minuto con la memoria fría. Una corrida de cinco minutos por versión del servidor.

- **Arreglo de la prueba:** antes, el conductor de la prueba esperaba la apertura entera (con lo
  secundario) para empezar a sondear. El teléfono sondea en cuanto llega lo esencial. Con el arreglo,
  la prueba mide más carga en los dos primeros minutos, la real. Los números de antes y de después del
  arreglo no se comparan entre sí.
- **Dónde se iba el tiempo de la base** (D1 Insights de la vista previa): la pregunta corta de Driver
  era cerca del 44 % del tiempo, unos 3,5 ms cada una. Repetida en la misma llamada tardaba 0,15 ms:
  casi todo era PREPARAR la consulta, que D1 hace en cada sondeo. Casi 2 de sus 2,6 ms eran de preparar
  la vista de conductores elegibles («¿hay un viaje que mover?»), aunque no hubiera ningún viaje.

| Con la prueba arreglada                      | Antes del sondeo liviano | Con el sondeo liviano |
| -------------------------------------------- | ------------------------ | --------------------- |
| Saturaciones                                 | 11.313                   | 5.956                 |
| Peticiones con error (todas salen al final)  | 2,97 %                   | 0,87 %                |
| Lo esencial de la apertura, p50 / p95        | 1,1 s / 13,7 s           | 0,36 s / 3,7 s        |
| Pantallas que no recibieron su dato al abrir | 3.235                    | 1.382                 |
| Saturaciones de la versión vieja             | 135                      | 58                    |
| Peticiones perdidas / otros errores 5xx      | 0 / 1                    | 0 / 0                 |

- **Driver en tres tandas, probado y descartado:** lo esencial ya, la campana de 3 a 10 s y las tarjetas
  de 20 a 90 s. Con el sondeo de antes, 13.139 saturaciones contra 11.313; con el liviano, 6.104 contra
  5.956. Solo pasa las saturaciones del minuto 1 al minuto 2, y lo esencial tarda más (p95 de 7,7 s).
  Se revirtió: no se publica complejidad que no baja la carga.
- **Lo que queda:** la ola de 300 aperturas en un minuto sobre una sola base sigue saturando en los dos
  primeros minutos, ahora la mitad. El techo es el trabajo total por apertura y por sondeo. El siguiente
  candidato medido es la consulta del despacho (la misma vista de elegibles, unos 2 ms, casi todo
  prepararla). Las bases por estado (C-BASE-POR-PAIS) reparten esa ola entre 25 bases.
