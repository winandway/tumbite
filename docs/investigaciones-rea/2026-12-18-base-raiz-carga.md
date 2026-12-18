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

- Las 24 rutas del arranque, sueltas: 117 llamadas. Juntas en `/datos/conductor/arranque`: 10 llamadas (lotes de lecturas).
- Saldo prepago: de 20 a 7. Campana (avisos): de 11 a 3.
- La consulta de alertas de regalo del saldo: de 317 filas a las del conductor (índice `alertas_regalo_conductor`).
- Avisos masivos: como mucho 30 conductores despertados por minuto.

## Pendiente de medir aparte

- «Lo que te falta» (14 llamadas) y «Tu verificación» (11) siguen secuenciales para las apps viejas; dentro del arranque ya salen en lotes.
