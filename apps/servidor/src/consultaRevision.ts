// Consulta compartida por el lector local y el servidor. Nunca acepta un destino del operador.
// Para correo entrante sin cuenta se exige el remitente autenticado que recibió Camila.
const candidatos = `WITH candidatos AS (
 SELECT k.id caso,k.motivo,p.id persona,coalesce(p.usuario_id,'') cuenta,
 m.id pregunta_id,m.texto pregunta,m.canal,p.idioma,l.id ultimo,k.creado_en,
 CASE WHEN u.correo_confirmado_en IS NOT NULL AND u.correo=p.correo COLLATE NOCASE THEN u.correo
 WHEN p.usuario_id IS NULL AND m.canal='correo' AND p.correo=c.de COLLATE NOCASE THEN c.de END destino,
 CASE WHEN (p.permiso_ia=1 AND p.permiso_ia_version='explicito-2026-12-10/app')
 OR (v.acepto=1 AND v.texto_version LIKE 'aviso-2026-12-10/%') THEN 1 ELSE 0 END datos
 FROM camila_casos k INDEXED BY camila_casos_abiertos
 JOIN camila_personas p ON p.id=k.persona_id
 JOIN camila_mensajes m ON m.id=(SELECT id FROM camila_mensajes WHERE persona_id=p.id AND autor='persona' ORDER BY creado_en DESC,rowid DESC LIMIT 1)
 JOIN camila_mensajes l ON l.id=(SELECT id FROM camila_mensajes WHERE persona_id=p.id ORDER BY creado_en DESC,rowid DESC LIMIT 1)
 LEFT JOIN usuarios u ON u.id=p.usuario_id
 LEFT JOIN verificacion_permiso_ia v ON v.conductor_id=p.usuario_id
 LEFT JOIN camila_correos c ON c.id=(SELECT id FROM camila_correos WHERE persona_id=p.id ORDER BY creado_en DESC,id DESC LIMIT 1)
 WHERE k.estado='abierto' AND (p.humano_hasta IS NULL OR p.humano_hasta<=CURRENT_TIMESTAMP)
 AND coalesce(p.permiso_ia,1)<>0 AND coalesce(v.acepto,1)<>0
 AND m.creado_en<=datetime('now','-2 minutes') AND (k.motivo IN ('ayuda','fallo_sigue','respuesta_reportada','molesta','reporte') OR
 (k.motivo='no_supo' AND EXISTS(SELECT 1 FROM camila_casos_retomados r WHERE r.caso_id=k.id AND r.resultado='al_equipo' AND r.en<=datetime('now','-5 minutes'))))
 AND NOT EXISTS(SELECT 1 FROM camila_mensajes e WHERE e.persona_id=p.id AND e.autor='equipo' AND e.creado_en>=k.creado_en AND e.creado_en>=m.creado_en)
), aptos AS (SELECT *,row_number() OVER(PARTITION BY pregunta_id ORDER BY creado_en DESC,caso) turno FROM candidatos WHERE destino IS NOT NULL AND (datos=1 OR canal IN ('correo','whatsapp','sms')))
`;
const libres = ` FROM aptos a WHERE turno=1 AND NOT EXISTS (SELECT 1 FROM revision_gerencia r WHERE r.pregunta_id=a.pregunta_id AND (r.caso<>a.caso OR r.estado<>'descartado' OR r.ultimo=a.ultimo))`;
export const bandeja =
  candidatos +
  `SELECT caso,motivo,persona,CASE WHEN datos=1 THEN cuenta ELSE '' END cuenta,pregunta_id,pregunta,ultimo,canal,idioma,datos` +
  libres +
  ` ORDER BY creado_en LIMIT 10`;
export const encolar =
  candidatos +
  `INSERT INTO revision_gerencia(respuesta,codigo,evidencia,caso,pregunta_id,ultimo,persona,cuenta,destino,datos)
 SELECT ?,?,?,caso,pregunta_id,ultimo,persona,cuenta,destino,datos` +
  libres +
  `
 AND caso=? AND pregunta_id=? AND ultimo=? AND persona=? AND CASE WHEN datos=1 THEN cuenta ELSE '' END=?
 ON CONFLICT(caso,pregunta_id) DO UPDATE SET respuesta=excluded.respuesta,codigo=excluded.codigo,evidencia=excluded.evidencia,ultimo=excluded.ultimo,persona=excluded.persona,cuenta=excluded.cuenta,destino=excluded.destino,datos=excluded.datos,estado='pendiente',creado_en=CURRENT_TIMESTAMP WHERE revision_gerencia.estado='descartado'`;
export const vigente =
  candidatos +
  `SELECT 1 FROM aptos WHERE turno=1 AND caso=? AND pregunta_id=? AND ultimo=? AND persona=? AND cuenta=? AND destino=? AND datos=?`;
