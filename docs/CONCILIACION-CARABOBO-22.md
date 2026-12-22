# Conciliación de Carabobo · 22 de diciembre de 2026

Lecturas de producción de Divoox mediante `carabobo` y `casos_carabobo`. La cuenta se valida con el sitio tumbite antes de cada consulta. Son dos consultas de lectura sucesivas, sin garantía de una instantánea compartida.

Se contaron 1.620 residentes declarados y 1.711 usuarios por zona, con 1.605 coincidencias. La diferencia de conjuntos es de 121 registros. El filtro explícito `es_prueba=0` devuelve 18 discrepancias. Los otros 103 quedan fuera de ese filtro.

| Motivo                                    | Cuentas | Sesiones vigentes (cuentas) | Conductores | Decisión                                                                         |
| ----------------------------------------- | ------: | --------------------------: | ----------: | -------------------------------------------------------------------------------- |
| Residencia declarada en Carabobo sin zona |      15 |                          14 |           0 | Conservar la residencia. Falta una zona confirmada por la dirección de servicio. |
| Zona de Carabobo sin residencia completa  |       3 |                           0 |           1 | Conservar la zona. Falta declaración de residencia completa.                     |

Ninguna de las 18 tenía operación abierta, visita registrada ni traslado anterior según los indicadores consultados. La zona de servicio por sí sola no acredita domicilio. El adaptador devuelve indicadores sin direcciones ni identificadores permanentes. Los números de fila son temporales y nunca deben usarse para escribir.

## Control local

Lecturas anónimas → validación de totales y grupos → informe agregado → retener los 18 casos en origen.

El verificador independiente `scripts/celdas/conciliar_carabobo.py` recibe por entrada estándar un arreglo JSON con los resultados íntegros de ambas consultas en ese orden. Rechaza inconsistencias y campos de identidad inesperados en los casos. Devuelve código 2 con pendientes, 1 si no puede validar y 0 sin discrepancias bajo ese filtro. El resultado observado fue 2. No está incorporado en el motor de migración y ninguna salida autoriza un traslado.

Las cinco pruebas locales en `scripts/celdas/test_conciliar_carabobo.py` pasaron con datos sintéticos. Para repetirlas desde este árbol de trabajo se usa el siguiente comando.

```sh
cd /Users/windocellc/Divoox/.worktrees/carabobo-bloqueo-22dic/scripts/celdas && python3 -B -m unittest test_conciliar_carabobo
```

Antes de cualquier corte futuro hay que repetir las dos lecturas tras la verificación de los datos que faltan. Se cerró la clasificación, quedan abiertas las correcciones individuales. No se modificaron usuarios, sesiones ni asignaciones.
