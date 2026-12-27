/**
 * C-CAMILA-SOPORTE-SIN-PERMISO: todas las fichas de UNA persona, no solo la que escribió: la ficha dada, sus
 * cuentas (la suya, la de su correo confirmado y las que confirmaron su mismo celular) y, de cada una, su ficha del
 * chat, la de su correo confirmado y la de su celular confirmado. `filas` da (i, p ficha, u cuenta, c correo
 * canónico); salen `cuentas(i, id)` y `fichas(i, id)`. Vive aquí porque el lector local importa este archivo solo.
 */
export const fichasSql = (filas: string) =>
  `filas(i, p, u, c) AS (${filas}), ${SUS_CUENTAS}, ${SU_CELULAR}, ${SUS_FICHAS}`;
// Tres piezas y no una (C-UNIONES-D1), y cada una usa la anterior UNA vez (C-MESAS-CTE): cada uso de un nombre de un
// WITH copia todas sus mesas, y la base rechaza la consulta entera al llegar a cien.
/** La cuenta de esa ficha, la dada y las que confirmaron el correo dado o el de la ficha. */
const SUS_CUENTAS = `base(i, id) AS (
    SELECT i, u FROM filas WHERE u <> ''
    UNION SELECT f.i, s.usuario_id FROM filas f CROSS JOIN camila_personas s ON s.id = f.p WHERE s.usuario_id IS NOT NULL
    UNION SELECT f.i, u.id FROM filas f LEFT JOIN camila_personas s ON s.id = f.p
            CROSS JOIN usuarios u ON u.correo_canonico IN (NULLIF(f.c, ''), s.correo)
           WHERE u.correo_confirmado_en IS NOT NULL
  )`;
/** Y las que confirmaron el mismo celular. */
const SU_CELULAR = `cuentas(i, id) AS (
    SELECT i, id FROM base
    UNION SELECT b.i, o.id FROM base b CROSS JOIN usuarios u ON u.id = b.id
            CROSS JOIN usuarios o ON o.telefono_canonico IN (u.telefono_canonico, '+' || u.telefono_canonico)
           WHERE u.telefono_verificado_en IS NOT NULL AND o.telefono_verificado_en IS NOT NULL
  )`;
/** De todas ellas, las fichas del chat: por cuenta, por correo confirmado y por celular confirmado. */
const SUS_FICHAS = `fichas(i, id) AS (
    SELECT i, p FROM filas WHERE p <> ''
    UNION SELECT f.i, p.id FROM filas f CROSS JOIN camila_personas p ON p.correo = f.c WHERE f.c <> ''
    UNION SELECT c.i, p.id FROM cuentas c LEFT JOIN usuarios u ON u.id = c.id
            CROSS JOIN camila_personas p ON (p.usuario_id = c.id
                   OR p.correo = CASE WHEN u.correo_confirmado_en IS NOT NULL THEN u.correo_canonico END
                   OR p.telefono = CASE WHEN u.telefono_verificado_en IS NOT NULL THEN '+' || ltrim(u.telefono_canonico, '+') END)
  )`;
/** Las filas de una persona que pidió que no se usen sus datos con IA, con cualquiera de sus fichas. */
export const MARCADAS_SQL =
  "SELECT DISTINCT f.i FROM fichas f CROSS JOIN camila_personas p ON p.id = f.id WHERE p.humano_hasta >= '9999'";

// Consulta compartida por el lector local y el servidor. Nunca acepta un destino del operador.
// C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026): ningún permiso frena WhatsApp, la web ni el correo. Lo escrito
// DENTRO de una app sale solo con el permiso de la app o, en Android, con la línea a la vista (`en_app`).
// Un «no» guardado no frena lo que se envió con esa línea. Lo contestado con el aviso que solo habla de las fotos (`VERSION_AVISO_IA_FOTOS`) no es un «no» para el chat. `datos` queda en 1: la tabla ya la tiene.
// Para correo entrante sin cuenta se exige el remitente autenticado que recibió Camila.
const candidatos = `WITH ${fichasSql("SELECT k.id, k.persona_id, '', '' FROM camila_casos k INDEXED BY camila_casos_abiertos WHERE k.estado = 'abierto'")}, marcadas AS (${MARCADAS_SQL}), candidatos AS (
 SELECT k.id caso,k.motivo,p.id persona,coalesce(p.usuario_id,'') cuenta,
 m.id pregunta_id,m.texto pregunta,m.canal,p.idioma,l.id ultimo,k.creado_en,
 CASE WHEN u.correo_confirmado_en IS NOT NULL AND u.correo=p.correo COLLATE NOCASE THEN u.correo
 WHEN p.usuario_id IS NULL AND m.canal='correo' AND p.correo=c.de COLLATE NOCASE THEN c.de END destino,
 1 datos,(coalesce(p.permiso_ia,1)<>0 AND (coalesce(v.acepto,1)<>0 OR v.texto_version LIKE 'aviso-2026-12-26/%') AND ((p.permiso_ia=1 AND p.permiso_ia_version='explicito-2026-12-10/app')
 OR (v.acepto=1 AND v.texto_version LIKE 'aviso-2026-12-10/%'))) OR coalesce(m.herramienta,'') LIKE 'linea-%' en_app
 FROM camila_casos k INDEXED BY camila_casos_abiertos
 JOIN camila_personas p ON p.id=k.persona_id
 JOIN camila_mensajes m ON m.id=(SELECT id FROM camila_mensajes WHERE persona_id=p.id AND autor='persona' ORDER BY creado_en DESC,rowid DESC LIMIT 1)
 JOIN camila_mensajes l ON l.id=(SELECT id FROM camila_mensajes WHERE persona_id=p.id ORDER BY creado_en DESC,rowid DESC LIMIT 1)
 LEFT JOIN usuarios u ON u.id=p.usuario_id
 LEFT JOIN verificacion_permiso_ia v ON v.conductor_id=p.usuario_id
 LEFT JOIN camila_correos c ON c.id=(SELECT id FROM camila_correos WHERE persona_id=p.id ORDER BY creado_en DESC,id DESC LIMIT 1)
 WHERE k.estado='abierto' AND (p.humano_hasta IS NULL OR p.humano_hasta<=CURRENT_TIMESTAMP)
 AND k.id NOT IN (SELECT i FROM marcadas) AND m.creado_en<=datetime('now','-2 minutes') AND (k.motivo IN ('ayuda','fallo_sigue','respuesta_reportada','molesta','reporte') OR
 (k.motivo='no_supo' AND EXISTS(SELECT 1 FROM camila_casos_retomados r WHERE r.caso_id=k.id AND r.resultado='al_equipo' AND r.en<=datetime('now','-5 minutes'))))
 AND NOT EXISTS(SELECT 1 FROM camila_mensajes e WHERE e.persona_id=p.id AND e.autor='equipo' AND e.creado_en>=k.creado_en AND e.creado_en>=m.creado_en)
), aptos AS (SELECT *,row_number() OVER(PARTITION BY pregunta_id ORDER BY creado_en DESC,caso) turno FROM candidatos WHERE destino IS NOT NULL AND (canal<>'app' OR en_app))
`;
const libres = ` FROM aptos a WHERE turno=1 AND NOT EXISTS (SELECT 1 FROM revision_gerencia r WHERE r.pregunta_id=a.pregunta_id AND (r.caso<>a.caso OR r.estado<>'descartado' OR r.ultimo=a.ultimo))`;
export const bandeja =
  candidatos +
  `SELECT caso,motivo,persona,cuenta,pregunta_id,pregunta,ultimo,canal,idioma,datos` +
  libres +
  ` ORDER BY creado_en LIMIT 10`;
export const encolar =
  candidatos +
  `INSERT INTO revision_gerencia(respuesta,codigo,evidencia,caso,pregunta_id,ultimo,persona,cuenta,destino,datos)
 SELECT ?,?,?,caso,pregunta_id,ultimo,persona,cuenta,destino,datos` +
  libres +
  `
 AND caso=? AND pregunta_id=? AND ultimo=? AND persona=? AND cuenta=?
 ON CONFLICT(caso,pregunta_id) DO UPDATE SET respuesta=excluded.respuesta,codigo=excluded.codigo,evidencia=excluded.evidencia,ultimo=excluded.ultimo,persona=excluded.persona,cuenta=excluded.cuenta,destino=excluded.destino,datos=excluded.datos,estado='pendiente',creado_en=CURRENT_TIMESTAMP WHERE revision_gerencia.estado='descartado'`;
export const vigente =
  candidatos +
  `SELECT 1 FROM aptos WHERE turno=1 AND caso=? AND pregunta_id=? AND ultimo=? AND persona=? AND cuenta=? AND destino=? AND datos=?`;
