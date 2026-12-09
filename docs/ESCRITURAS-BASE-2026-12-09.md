# Escrituras de la base de producción — reparto del 8 dic 2026 y qué se hizo

Fuente: estadísticas de D1 de Cloudflare por consulta (`d1QueriesAdaptiveGroups`, solo lectura; la misma vía que `scripts/vigilancia/escrituras-base.mjs`). Base de producción, día 2026-12-08 (UTC). Tope diario de la regla de costos: 10.000 filas.

**Total: 78.416 filas escritas en 102 consultas distintas** (el parte del correo decía 75.077; la diferencia es la ventana horaria del parte).

## Reparto

| Grupo                                                                                        |  Filas | Parte |
| -------------------------------------------------------------------------------------------- | -----: | ----: |
| GPS del conductor (búfer de dos minutos, ficha del conductor, distancia del viaje)           | 46.905 |  60 % |
| Dinero y saldos (lotes y movimientos de saldo del cliente, libro, usos de saldo)             | ~6.900 |   9 % |
| Altas y cuentas (usuarios, códigos por SMS, confirmaciones, sesiones, documentos)            | ~6.400 |   8 % |
| Mensajes y avisos (avisos enviados, WhatsApp y SMS, mensajes del viaje, Camila)              | ~3.900 |   5 % |
| Rastros y embudo (intentos de acceso, rastro de cuenta, embudo anónimo, acciones del equipo) | ~3.600 |   5 % |
| Reloj, contadores y límites (marca del minuto, contadores, intentos por minuto)              | ~2.500 |   3 % |
| Errores del servidor                                                                         |    684 |   1 % |
| Resto (60 consultas pequeñas)                                                                | ~7.500 |   9 % |

Las seis consultas del GPS, de mayor a menor:

| Consulta                                                                          | Veces |  Filas |
| --------------------------------------------------------------------------------- | ----: | -----: |
| `INSERT INTO ubicaciones_recientes` (guardar el punto)                            | 6.896 | 20.688 |
| `UPDATE repartidores SET lat, lng, ubicacion_en` (la ficha, cada lectura)         | 7.125 | 14.194 |
| `DELETE FROM ubicaciones_recientes` (puntos de más de 2 min)                      | 6.267 |  7.402 |
| `UPDATE repartidores SET lat, lng, zona_id, area_id, geohash` (ficha con índices) |   556 |  2.780 |
| `UPDATE viajes SET distancia_m_real` (kilómetros del viaje en curso)              | 6.393 |  1.183 |
| `UPDATE repartidores SET conectado, …` (conectar y desconectar)                   |   155 |    658 |

## Qué es «escribir por mirar» y qué se hizo

- **El contador interno del búfer del GPS (hecho, C-UBICACIONES-SIN-AUTOINCREMENTO).** `ubicaciones_recientes` nació con `AUTOINCREMENT` y cada punto escribía también la fila de `sqlite_sequence`: tres filas por punto. Sin `AUTOINCREMENT`, dos. El despacho no cambia: mismos puntos, mismas lecturas. **Ahorro: unas 6.900 filas al día (el 9 %).**
- **Ya tenían freno, no se tocan:** la marca del reloj (una escritura por minuto, 1.440 al día), el «visto» del dispositivo (como mucho cada 10 minutos), el GPS sin trabajo (una muestra por minuto, C-ESCRITURAS-GPS) y la ficha con índices (solo cuando cambia de celda, C-ESCRITURAS-GPS).
- **No son «por mirar», son el negocio:** dinero y saldos, altas, mensajes, avisos y el rastro de seguridad de las cuentas. Bajan solo si baja el uso.
- **Los errores del servidor (684 filas, 228 errores)** no cuestan mucho, pero cada uno es un fallo que alguien vio: se revisan aparte.

**Antes: 78.416 filas al día. Después de este cambio: unas 71.500.** El 60 % sigue siendo el GPS.

## Lo que decide Richard (no se tocó: es el GPS del despacho)

Con unos 15 conductores conectados (estimado por el ritmo de puntos), el GPS solo ya escribe unas 40.000 filas al día; con 100, a ese mismo ritmo, serían unas 270.000 (cálculo, no medido). El tope de 10.000 no alcanza para una flota en vivo. Las salidas:

1. **Sacar la posición en vivo de la base y llevarla al servidor de tiempo real** (el Worker `tumbite-tiempo-real`, que ya existe en Cloudflare). La base guardaría solo lo que hace falta para el dinero y el historial (inicio y fin del viaje, kilómetros). Es como lo hacen los grandes: la posición en vivo vive en memoria, no en la base. Baja el GPS casi a cero.
2. **Guardar la ficha del conductor menos seguido cuando no tiene trabajo** (por ejemplo, solo si se movió más de 100 metros o pasó un minuto). Baja unas 10.000 filas, pero las ofertas usarían una posición de hasta un minuto de antigüedad.
3. **Subir el tope diario** de la regla de costos al tamaño real de la flota y vigilar el costo en dinero en vez de en filas.
