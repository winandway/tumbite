-- Conciliación de Carabobo (VE-CAR, estado G). SOLO LECTURA y solo conteos: ninguna consulta devuelve
-- nombres, correos, teléfonos ni identificadores de cuentas. Son dos lecturas sucesivas (sin instantánea
-- compartida): si entre una y otra cambia algo, el verificador las rechaza y se repiten.
-- Residente = lugar_pais 'VE' y lugar_estado 'G'. Por zona = la zona de la cuenta es de Carabobo según
-- zonas.region ('G' o 'CAR'). Se usan con scripts/celdas/conciliar-carabobo.mjs.

-- @lectura totales
WITH zc AS (SELECT id FROM zonas WHERE pais = 'VE' AND region IN ('G', 'CAR')),
u AS (
  SELECT id, es_prueba,
    COALESCE(lugar_pais = 'VE' AND lugar_estado = 'G', 0) AS residente,
    COALESCE(zona_id IN (SELECT id FROM zc), 0) AS zona,
    (zona_id IS NULL OR zona_id = '') AS sin_zona
  FROM usuarios
)
SELECT
  COALESCE(SUM(residente), 0) AS residentes,
  COALESCE(SUM(zona), 0) AS por_zona,
  COALESCE(SUM(residente AND zona), 0) AS coincidencias,
  COALESCE(SUM(residente AND sin_zona), 0) AS residentes_sin_zona,
  COALESCE(SUM(residente AND NOT zona AND NOT sin_zona), 0) AS otra_zona_o_desconocida,
  COALESCE(SUM(zona AND NOT residente), 0) AS zona_sin_residencia_coincidente,
  COALESCE(SUM(es_prueba = 0 AND residente <> zona), 0) AS excepciones_no_prueba
FROM u;

-- @lectura casos
WITH zc AS (SELECT id FROM zonas WHERE pais = 'VE' AND region IN ('G', 'CAR')),
u AS (
  SELECT id, rowid AS orden,
    COALESCE(lugar_pais = 'VE' AND lugar_estado = 'G', 0) AS residente,
    COALESCE(zona_id IN (SELECT id FROM zc), 0) AS zona,
    (zona_id IS NULL OR zona_id = '') AS sin_zona,
    (zona_id IS NOT NULL AND zona_id <> '' AND zona_id NOT IN (SELECT id FROM zonas)) AS zona_no_catalogada,
    (lugar_estado IS NOT NULL AND lugar_estado <> '') AS residencia_declarada
  FROM usuarios
  WHERE es_prueba = 0
)
SELECT
  ROW_NUMBER() OVER (ORDER BY orden) AS caso,
  residente, zona, sin_zona, zona_no_catalogada, residencia_declarada,
  EXISTS (SELECT 1 FROM repartidores r WHERE r.usuario_id = u.id) AS conductor,
  EXISTS (SELECT 1 FROM sesiones s WHERE s.usuario_id = u.id AND s.expira_en > datetime('now')) AS sesion_vigente,
  EXISTS (SELECT 1 FROM visitas_conductor v WHERE v.usuario_id = u.id) AS visita_registrada,
  EXISTS (SELECT 1 FROM mudanzas_cuenta m WHERE m.usuario_id = u.id) AS traslado_previo,
  (EXISTS (SELECT 1 FROM operaciones o WHERE (o.cliente_id = u.id OR o.conductor_id = u.id)
             AND o.estado_general NOT IN ('terminada', 'cancelada', 'sin_conductor'))
   OR EXISTS (SELECT 1 FROM pedidos p WHERE (p.cliente_id = u.id OR p.repartidor_id = u.id)
             AND p.estado NOT IN ('entregado', 'cancelado'))) AS operacion_abierta
FROM u
WHERE residente <> zona
ORDER BY orden
LIMIT 101;
