import { sha256 } from '../cripto';
import type { Env } from '../env';
import { basesDeLosTopes } from '../topesGlobales';
import { leerAjustesAvisos } from '../avisosWhatsapp';
import { diagnostico } from './inteligencia';

// Solo texto recibido por el webhook firmado. Ni el código de acceso ni el permiso de IA son opt-in.
export async function marcaPermiso(id: string, telefono: string) {
  return 'permiso_driver_v1:' + (await sha256(id + ':' + telefono.replace(/\D/g, '')));
}
export function permisoDriver(texto: string) {
  return /^(acepto avisos tecnicos de divoox driver por whatsapp|i agree to divoox driver technical alerts on whatsapp)$/.test(
    texto
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  );
}

export function enHorario(zona: string | null, ahora: Date) {
  if (!zona) return false;
  const hora = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', hourCycle: 'h23' }).format(
      ahora,
    ),
  );
  return hora >= 9 && hora < 18;
}

// Un intento global cada quince minutos. Una reserva incierta también consume el turno.
export async function reservarTurno(env: Env, db: D1Database, ahora: Date) {
  const [central] = await basesDeLosTopes(env, db);
  if (!central) return false;
  const coste = Math.max(1, Math.ceil((await leerAjustesAvisos(db)).costoUsd * 100));
  if (!Number.isFinite(coste) || coste > 500) return false;
  const dia = ahora.toISOString().slice(0, 10),
    ms = ahora.getTime();
  const r = await central
    .prepare(
      `INSERT INTO config(clave,valor) VALUES('camila_driver_turno',json_object('ms',?1,'dia',?2,'centavos',?3))
 ON CONFLICT(clave) DO UPDATE SET valor=json_object('ms',?1,'dia',?2,'centavos',?3+
 CASE WHEN json_extract(valor,'$.dia')=?2 THEN json_extract(valor,'$.centavos') ELSE 0 END),actualizado_en=datetime('now')
 WHERE json_extract(valor,'$.ms')<=?1-900000 AND (json_extract(valor,'$.dia')<>?2 OR json_extract(valor,'$.centavos')+?3<=500)`,
    )
    .bind(ms, dia, coste)
    .run();
  return r.meta.changes === 1;
}

export async function contextoDriver(db: D1Database, id: string, caso: string) {
  const r = await db
    .prepare(
      `SELECT z.zona_horaria zona,s.causa,s.avisos,s.ultimo_aviso_en,
 EXISTS(SELECT 1 FROM rezagados_bajas WHERE usuario_id=u.id) baja,
 (SELECT m.herramienta FROM camila_personas p JOIN camila_mensajes m ON m.persona_id=p.id WHERE p.usuario_id=u.id
 AND m.autor='persona' AND m.canal='whatsapp' AND m.herramienta GLOB 'permiso_driver_v1:*' AND ltrim(coalesce(p.telefono,u.telefono_canonico),'+')=ltrim(u.telefono_canonico,'+')
 AND m.creado_en>=u.telefono_verificado_en AND m.creado_en>datetime('now','-30 days') ORDER BY m.creado_en DESC,m.rowid DESC LIMIT 1) permiso, u.telefono_canonico tel,
 EXISTS(SELECT 1 FROM dispositivos d WHERE d.usuario_id=u.id AND d.activo=1 AND (d.app IS NULL OR d.app='repartidor')) aparato,
 EXISTS(SELECT 1 FROM rastro_cuenta r WHERE r.usuario_id=u.id AND r.app='repartidor' AND r.tipo='entrada' AND r.creado_en>s.ultimo_aviso_en) nuevo,
 (EXISTS(SELECT 1 FROM tickets t WHERE t.usuario_id=u.id AND t.estado='abierto') OR EXISTS(SELECT 1 FROM cuentas_trabadas t JOIN contactos_seguimiento_zona x ON x.incidente_id=t.id WHERE t.conductor_id=u.id AND t.resuelta_en IS NULL)) ticket,
 EXISTS(SELECT 1 FROM camila_personas p WHERE p.usuario_id=u.id AND (p.humano_hasta>datetime('now') OR
 EXISTS(SELECT 1 FROM camila_casos c WHERE c.persona_id=p.id AND c.estado='abierto') OR
 EXISTS(SELECT 1 FROM camila_mensajes m WHERE m.persona_id=p.id AND m.creado_en>=coalesce(s.ultimo_aviso_en,s.abierto_en)
 AND (m.autor='equipo' OR (m.autor='persona' AND coalesce(m.herramienta,'') NOT GLOB 'permiso_driver_v1:*') OR m.reportado_en IS NOT NULL)))) respuesta,
 (SELECT substr(m.texto,1,250) FROM camila_mensajes m JOIN camila_personas p ON p.id=m.persona_id
 WHERE p.usuario_id=u.id AND m.autor='persona' AND m.creado_en>datetime('now','-30 days') AND coalesce(m.herramienta,'') NOT GLOB 'permiso_driver_v1:*'
 ORDER BY m.creado_en DESC,m.rowid DESC LIMIT 1) texto,
 EXISTS(SELECT 1 FROM trabadas_seguimiento a WHERE a.conductor_id=u.id AND a.id<>s.id AND a.avisos>0 AND a.ultimo_aviso_en>datetime('now','-30 days')) previo,
 EXISTS(SELECT 1 FROM rezagados_mensajes m WHERE m.usuario_id=u.id AND m.origen='trabada:'||s.id||':'||(s.avisos+1)) intento
 FROM trabadas_seguimiento s JOIN usuarios u ON u.id=s.conductor_id LEFT JOIN zonas z ON z.id=s.zona_id
 WHERE u.id=? AND s.id=? AND s.cerrado_en IS NULL AND u.activo=1 AND u.es_prueba=0`,
    )
    .bind(id, caso)
    .first<{
      zona: string | null;
      causa: string;
      avisos: number;
      ultimo_aviso_en: string | null;
      baja: number;
      permiso: string | null;
      tel: string | null;
      aparato: number;
      nuevo: number;
      ticket: number;
      respuesta: number;
      texto: string | null;
      previo: number;
      intento: number;
    }>();
  if (!r) return null;
  const contexto = diagnostico(r.causa, r.texto ?? '');
  const pausa =
    r.baja ||
    r.ticket ||
    r.respuesta ||
    r.previo ||
    r.intento ||
    contexto === 'ausencia' ||
    contexto === 'revision' ||
    contexto === 'demanda' ||
    /no (?:quiero|voy a|estoy) trabaj|no me escrib|do not contact|not working/i.test(r.texto ?? '');
  return {
    zona: r.zona,
    permiso:
      r.tel && r.permiso && r.permiso === (await marcaPermiso(id, r.tel))
        ? r.tel.replace(/\D/g, '')
        : null,
    aparato: !!r.aparato,
    pausa: !!pausa,
    nuevaActividad: !!r.nuevo,
    anterior: r.causa,
    avisos: r.avisos,
  };
}

// Solo feedback agregado. Nunca se copian mensajes entre personas.
export async function alertasReportadas(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.paso FROM camila_mensajes m JOIN camila_personas p ON p.id=m.persona_id
 JOIN rezagados_mensajes r ON r.usuario_id=p.usuario_id AND r.origen LIKE 'trabada:%'
 AND abs(unixepoch(m.creado_en)-unixepoch(r.creado_en))<=120
 WHERE m.herramienta='aviso_trabada' AND m.reportado_en>datetime('now','-30 days')
 GROUP BY r.paso HAVING count(DISTINCT r.usuario_id)>=3`,
    )
    .all<{ paso: string }>();
  return new Set(results.map((x) => x.paso));
}
