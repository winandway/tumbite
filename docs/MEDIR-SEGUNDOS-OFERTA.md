# Cómo medir el cambio de los segundos para aceptar (C-OFERTA-SEGUNDOS-PANEL)

Orden de Richard por Gerencia, 16 dic 2026: probar 35 segundos en lugar de 30 y, después de una
semana, comparar el antes y el después. Todos los países, viajes y envíos (la Comida no entra).

## Cuándo medir

- **Corte:** la hora en que la oferta empezó a durar 35 segundos en producción. Si nadie tocó el panel, es la hora en que el tren llegó a producción. Si alguien guardó la tarjeta, es la hora de ese cambio en la auditoría:

  ```sql
  SELECT creado_en, despues_json FROM auditoria_admin
   WHERE accion = 'oferta_segundos.cambiar' ORDER BY id;
  ```

- **Antes:** los 7 días anteriores al corte. **Después:** los 7 días que siguen al corte (se mide al cumplirse la semana).
- Solo lectura, con la API de consultas de la base de producción. No escribe nada.

## Qué se mide (por servicio, y por país si hay volumen)

1. **Porcentaje de aceptación:** ofertas aceptadas sobre las ofertas que terminaron (aceptadas, rechazadas o vencidas). Las retiradas no cuentan, porque las quitó el sistema y no el conductor.
2. **Tiempo hasta aceptar:** el promedio y la mediana, en segundos, solo de las aceptadas.
3. **Aceptadas después de los 30 segundos:** las que con el tiempo viejo se habrían perdido. Es lo que justifica los 35.
4. **Vencidas:** cuántas se dejaron vencer sin responder.

Una fila de `ofertas_operacion` guarda la última vuelta de esa oferta, porque la reoferta reescribe `creada_en`. Por eso se mide por fila y no por viaje.

```sql
-- Cambia :desde y :hasta por cada ventana (antes y después), en UTC «AAAA-MM-DD HH:MM:SS».
SELECT o.servicio_id                                                    AS servicio,
       z.pais                                                           AS pais,
       COUNT(*)                                                         AS ofertas,
       SUM(f.estado = 'aceptada')                                       AS aceptadas,
       ROUND(100.0 * SUM(f.estado = 'aceptada') / COUNT(*), 1)         AS pct_aceptacion,
       SUM(f.estado = 'vencida')                                        AS vencidas,
       ROUND(AVG(CASE WHEN f.estado = 'aceptada'
                 THEN (julianday(f.respondida_en) - julianday(f.creada_en)) * 86400 END), 1)
                                                                        AS seg_promedio_aceptar,
       SUM(f.estado = 'aceptada'
           AND (julianday(f.respondida_en) - julianday(f.creada_en)) * 86400 > 30)
                                                                        AS aceptadas_despues_de_30,
       ROUND(AVG((julianday(f.expira_en) - julianday(f.creada_en)) * 86400), 0)
                                                                        AS seg_que_duraba
  FROM ofertas_operacion f
  JOIN operaciones o ON o.id = f.operacion_id
  JOIN zonas z ON z.id = o.zona_id
 WHERE f.creada_en >= :desde AND f.creada_en < :hasta
   AND f.estado IN ('aceptada', 'rechazada', 'vencida')
 GROUP BY o.servicio_id, z.pais
 ORDER BY ofertas DESC;
```

Para la mediana, saca la lista de tiempos de las aceptadas y ordénala fuera de la base, porque SQLite no trae mediana:

```sql
SELECT ROUND((julianday(respondida_en) - julianday(creada_en)) * 86400, 1) AS seg
  FROM ofertas_operacion
 WHERE estado = 'aceptada' AND creada_en >= :desde AND creada_en < :hasta
 ORDER BY seg;
```

## Cómo leerlo

- La columna `seg_que_duraba` comprueba que la ventana es la correcta: antes da 30 y después da 35, o lo que diga el panel.
- **Sirvió** si sube el porcentaje de aceptación, o si bajan las vencidas, sin que el tiempo de espera del pasajero suba de forma notable. Además, `aceptadas_despues_de_30` deja de ser cero: esas son las que antes se perdían.
- Si el porcentaje no cambia y las aceptadas después de 30 son muy pocas, los 35 no aportan. Se puede volver a 30 desde la misma tarjeta, sin publicar nada.
- Para el reporte a Richard, la cifra va en palabras («de cada cien ofertas se aceptaban 62 y ahora 68»), una idea por frase.
- La base del 16 dic, con 30 segundos y 14 días: 190 aceptadas, el 68 % en 15 segundos o menos, un promedio de 13,2 s y 31 que tardaron más de 20 s.
