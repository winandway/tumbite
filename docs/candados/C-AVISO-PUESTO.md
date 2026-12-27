# C-AVISO-PUESTO (26 dic 2026) — todos los países, Driver para Android y servidor

## Por qué

- No se sabía si una oferta de viaje que venció llegó a sonar. `vista_en` solo se marca cuando Driver
  ABIERTA pregunta, y el recibo «entregado» solo dice que Google aceptó el aviso.
- La marca de «aviso puesto» la aprobó Gerencia el 26 dic 2026 (sesión de control) para medir por qué
  vencen las ofertas. Es una medida, no una función nueva.

## Qué se hizo

- **Driver.** Cuando la tarea de fondo pinta la oferta (`ofertaDesdeFondo`), y solo DESPUÉS de ponerla,
  manda un código corto (`apps/repartidor/src/avisoPuesto.ts`). Sin red, sin sesión o con el servidor
  caído la oferta sigue igual: no lanza, no reintenta y espera cuatro segundos como mucho.
- **El código** es «camino:sonido» (`packages/compartido/src/avisoPuesto.ts`). Camino: `nativo`, `normal`
  o `no`. Sonido: `ok`, `avisos` (avisos de la app apagados), `canal` (canal de ofertas apagado),
  `canal_mudo`, `no_molestar`, `silencio`, `vibracion` o `nd` (no se pudo saber).
- **Módulo nativo.** `comoSuena` solo mira; no pide ningún permiso nuevo.
- **Servidor.** `POST /datos/conductor/ofertas/:id/aviso-puesto` anota `puesta_en` (hora del servidor) y
  `puesta_codigo` en la fila de ESE conductor, una sola vez. Si la oferta vive en la base del estado donde
  está de visita, la anota allí. La vuelta siguiente de la oferta limpia las dos columnas.

## Cómo se lee (solo lectura)

Se corre en cada base. Antes hay que cambiar 999999 por el número de compilación de la primera Driver con
la marca (la 0.1.N es el número N). Sin cambiarlo, lo que no trae marca sale «no_se_sabe».

```sql
WITH primera(n) AS (VALUES (999999)),
o AS (
  SELECT f.puesta_en, f.puesta_codigo, f.vista_en, f.aviso_estado,
    -- La versión con la que se conectó ANTES de esta oferta, no la que tiene hoy.
    (SELECT CASE WHEN i.plataforma = 'android' THEN i.version END FROM conexion_intentos i
      WHERE i.conductor_id = f.conductor_id AND i.evento = 'conectado' AND i.en <= f.creada_en
      ORDER BY i.en DESC LIMIT 1) AS version,
    -- Solo pinta la oferta la propia Driver si le llega como aviso de datos.
    EXISTS (SELECT 1 FROM dispositivos d WHERE d.usuario_id = f.conductor_id AND d.activo = 1
      AND d.app = 'repartidor') AND NOT EXISTS (SELECT 1 FROM dispositivos d
      WHERE d.usuario_id = f.conductor_id AND d.activo = 1 AND d.app = 'repartidor'
        AND instr(',' || COALESCE(d.capacidades, '') || ',', ',oferta-pantalla-completa,') = 0) AS por_datos
    FROM ofertas_operacion f
   WHERE f.estado = 'vencida' AND f.creada_en >= datetime('now', '-7 days')
)
SELECT COALESCE(o.version, '?') AS version,
  CASE
    WHEN o.puesta_codigo LIKE '%:nd' AND o.puesta_codigo NOT LIKE 'no:%' THEN 'llego_sin_saber_si_podia_sonar'
    WHEN o.puesta_en IS NOT NULL AND o.puesta_codigo NOT IN ('nativo:ok', 'normal:ok') THEN 'llego_sin_poder_sonar'
    WHEN o.puesta_en IS NOT NULL OR o.vista_en IS NOT NULL THEN 'llego_y_no_contesto'
    WHEN o.aviso_estado IN ('sin_telefono', 'no_enviado') THEN 'no_se_mando'
    WHEN o.aviso_estado = 'enviado' AND o.por_datos AND o.version LIKE '0.1.%'
      AND CAST(substr(o.version, 5) AS INTEGER) >= (SELECT n FROM primera) THEN 'no_llego'
    ELSE 'no_se_sabe'
  END AS que_paso,
  COUNT(*) AS ofertas
  FROM o GROUP BY 1, 2 ORDER BY 1, 3 DESC;
```

## Lo que esta medida no puede decir

- «No llegó» incluye el caso raro de un aviso que se puso y no se pudo contar (sin red en esos segundos).
- «Llegó y no contestó» quiere decir que nada del teléfono le impedía sonar, no que alguien lo oyó.
- Driver vieja, iPhone, o una oferta que le llegó como aviso normal (lo pinta Android, no la app): «no se
  sabe». Cuando la oferta por datos vaya a todo Driver de Android (C-OFERTA-MUDA), se quita la
  condición `por_datos`, contando solo ofertas de esa fecha en adelante.
- Un aviso de la primera vuelta que llegue muy tarde puede marcar la segunda.
- La prueba de timbre y las ofertas de comida no se marcan.

## Cómo comprobar

- `apps/repartidor/src/avisoPuesto.test.ts` (orden, servidor caído, topes, avisos apagados),
  `apps/servidor/src/avisoPuesto.test.ts` (una escritura, oferta ajena, segunda vuelta, esta misma consulta) y
  el caso de `apps/servidor/src/rutas/despachoVisitante.test.ts` (la oferta en otra base).
- Rojo visto en la nube (verify 52028306462) con la marca mal hecha a propósito: contada antes de sonar, sin
  tope, en cualquier fila, sin limpiar la segunda vuelta y sin la base de visita.

## Qué NO tocar

- El aviso se pone primero y se cuenta después. Nunca al revés, y nunca sin tope.
- Ninguna regla (despacho, orden, reintentos, castigos) puede leer `puesta_en` ni `puesta_codigo`: hay
  una prueba que lo revisa.
- Ningún permiso nuevo de Android por esto.
