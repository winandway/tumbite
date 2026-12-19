import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { limiteIntentos } from '../seguridad';
import { leerCuerpo } from '../validar';
import { telefonoE164 } from '../sms';

// Solo esta zona. Una ficha vieja nunca es autorización para consultar un teléfono.
export const pilotoSql = `CASE WHEN o.zona_id='VE-CAR-VALENCIA' AND o.tipo_operacion='viaje_pasajero'
 AND v.pasajero_nombre IS NULL AND v.pasajero_telefono IS NULL AND v.menor_nombre IS NULL
 THEN (SELECT valor FROM config WHERE clave='contacto_valencia' AND valor IN ('guia','directo')) END`;
export const contacto = new Hono<{ Bindings: Env; Variables: Variables }>();
const cuerpo = z
  .object({
    accion: z.enum(['estado', 'permitir', 'revocar', 'marcar', 'movimiento']),
    asignacion: z.number().int().nonnegative().optional(),
  })
  .strict();
const autorizado = ` FROM operaciones o JOIN viajes v ON v.operacion_id=o.id
 JOIN zonas z ON z.id=o.zona_id AND z.pais='VE'
 JOIN usuarios p ON p.id=o.cliente_id AND p.activo=1
 LEFT JOIN usuarios d ON d.id=o.conductor_id
 LEFT JOIN asignaciones_operacion a ON a.operacion_id=o.id AND a.conductor_id=d.id AND a.fin IS NULL
 WHERE o.id=?1 AND (${pilotoSql}) IS NOT NULL
 AND ((?2='cliente' AND p.id=?3) OR (?2='repartidor' AND d.id=?3))
 AND ((v.estado='buscando' AND o.estado_general='buscando' AND o.conductor_id IS NULL
 AND NOT EXISTS (SELECT 1 FROM asignaciones_operacion WHERE operacion_id=o.id))
 OR (a.id IS NOT NULL AND d.activo=1 AND d.id<>p.id
 AND ((v.estado IN ('asignado','conductor_llego') AND o.estado_general='asignada')
 OR (v.estado='en_curso' AND o.estado_general='en_curso'))
 AND NOT EXISTS (SELECT 1 FROM bloqueos_usuario WHERE (usuario_id=p.id AND bloqueado_id=d.id) OR (usuario_id=d.id AND bloqueado_id=p.id))
 AND NOT EXISTS (SELECT 1 FROM conductor_bloqueos WHERE conductor_id=d.id AND levantado_en IS NULL AND desde<=datetime('now') AND (hasta IS NULL OR hasta>datetime('now')))))`;
const permiso = (
  rol: 'cliente' | 'repartidor',
  alias: 'p' | 'd',
) => `COALESCE((SELECT k.permite AND k.verificado_en=${alias}.telefono_verificado_en AND k.actualizado>datetime('now','-2 hours')
 FROM contacto_valencia k WHERE k.operacion_id=o.id AND k.rol='${rol}'
 AND (k.asignacion=a.id OR (k.asignacion=0 AND NOT EXISTS
 (SELECT 1 FROM asignaciones_operacion anterior WHERE anterior.operacion_id=o.id AND anterior.id<a.id)))
 ORDER BY k.asignacion DESC LIMIT 1),0)`;
const soloDirecto = ` AND (${pilotoSql})='directo'`;
const consulta = `SELECT (${pilotoSql}) AS modo, COALESCE(a.id,0) AS turno, p.telefono AS pasajero, d.telefono AS conductor,
 p.telefono_verificado_en AS pv, d.telefono_verificado_en AS dv,
 ${permiso('cliente', 'p')} AS pc, ${permiso('repartidor', 'd')} AS dc,
 EXISTS(SELECT 1 FROM avisos_permiso WHERE usuario_id=?3 AND app=?2 AND estado='negado') AS negado
 ${autorizado}`;
function celular(valor: string | null) {
  const n = telefonoE164(valor, 'VE');
  return n && /^\+584\d{9}$/.test(n) ? n : null;
}
contacto.post('/viajes/:id/contacto', limiteIntentos(45, 60000), async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const { accion, asignacion } = await leerCuerpo(c, cuerpo);
  const id = c.req.param('id');
  c.header('Cache-Control', 'private, no-store');
  const args = [id, u.rol, u.id];
  const cerrado = () => c.json({ disponible: false });
  const cliente = u.rol === 'cliente';
  if (accion !== 'estado') {
    if (asignacion === undefined || (!asignacion && (!cliente || accion === 'marcar')))
      return cerrado();
    if (accion === 'revocar' && cliente && asignacion === 0) {
      // Si se aceptó justo al retirar el permiso, retirar también la autorización previa.
      await db
        .prepare(
          "UPDATE contacto_valencia SET permite=0 WHERE operacion_id=? AND rol='cliente' AND asignacion=0 AND EXISTS (SELECT 1 FROM operaciones WHERE id=? AND cliente_id=?)",
        )
        .bind(id, id, u.id)
        .run();
    }
    const verifica = cliente ? 'p.telefono_verificado_en' : 'd.telefono_verificado_en';
    if (accion === 'movimiento') {
      if (cliente) return cerrado();
      await db
        .prepare(
          `INSERT INTO contacto_valencia(operacion_id,asignacion,rol,movimiento)
    SELECT o.id,a.id,?2,datetime('now') ${autorizado} AND a.id=?4 AND v.estado='asignado'
    ON CONFLICT(operacion_id,asignacion,rol) DO UPDATE SET movimiento=COALESCE(movimiento,excluded.movimiento)`,
        )
        .bind(...args, asignacion)
        .run();
      return c.json({ ok: true });
    }
    if (accion === 'permitir' || accion === 'revocar') {
      await db
        .prepare(
          `INSERT INTO contacto_valencia(operacion_id,asignacion,rol,permite,verificado_en)
    SELECT o.id,?4,?2,?5,${verifica} ${autorizado} ${soloDirecto} AND COALESCE(a.id,0)=?4
    ON CONFLICT(operacion_id,asignacion,rol) DO UPDATE SET permite=excluded.permite,verificado_en=excluded.verificado_en,actualizado=datetime('now')`,
        )
        .bind(...args, asignacion, Number(accion === 'permitir'))
        .run();
    } else {
      const intento = await db
        .prepare(
          `INSERT INTO contacto_valencia(operacion_id,asignacion,rol,intentos,permite,verificado_en,actualizado)
    SELECT o.id,a.id,?2,1,1,${verifica},(SELECT actualizado FROM contacto_valencia WHERE operacion_id=o.id AND rol=?2 AND asignacion IN (0,a.id) ORDER BY asignacion DESC LIMIT 1)
    ${autorizado} ${soloDirecto} AND a.id=?4 AND ${permiso('cliente', 'p')} AND ${permiso('repartidor', 'd')}
    ON CONFLICT(operacion_id,asignacion,rol) DO UPDATE SET intentos=intentos+1 WHERE intentos<3`,
        )
        .bind(...args, asignacion)
        .run();
      if (!intento.meta.changes) return cerrado();
    }
  }
  const r = await db
    .prepare(consulta)
    .bind(...args)
    .first<{
      modo: string;
      turno: number;
      pasajero: string;
      conductor: string;
      pv: string;
      dv: string;
      pc: number;
      dc: number;
      negado: number;
    }>();
  if (!r || (asignacion !== undefined && asignacion !== r.turno)) return cerrado();
  const p = celular(r.pasajero),
    d = celular(r.conductor);
  const apto = Boolean(r.modo === 'directo' && p && r.pv && (!r.turno || (d && r.dv && p !== d)));
  const ambos = Boolean(apto && r.turno && r.pc && r.dc);
  if (accion === 'marcar') return ambos ? c.json({ telefono: cliente ? d : p }) : cerrado();
  return c.json({
    disponible: true,
    apto,
    asignacion: r.turno,
    permite: Boolean(cliente ? r.pc : r.dc),
    ambos,
    negado: Boolean(r.negado),
  });
});

// Cohorte comparable: una asignación, sin mezclar las conversaciones de otras parejas.
export async function resumenValencia(db: D1Database) {
  return db
    .prepare(
      `WITH cohorte AS (
 SELECT o.id,v.estado,v.llego_en,v.iniciado_en,a.inicio,
 (SELECT movimiento FROM contacto_valencia WHERE operacion_id=o.id AND asignacion=a.id AND rol='repartidor') AS marcha,
 EXISTS(SELECT 1 FROM sms_respaldo_viaje WHERE operacion_id=o.id AND motivo='mensaje') AS reservaSms,
 EXISTS(SELECT 1 FROM sms_respaldo_viaje WHERE operacion_id=o.id AND motivo='mensaje' AND enviado=1) AS salidaSms,
 (SELECT SUM(intentos) FROM contacto_valencia WHERE operacion_id=o.id AND asignacion=a.id) AS intentos,
 EXISTS(SELECT 1 FROM avisos_permiso WHERE usuario_id=o.cliente_id AND app='cliente' AND estado='negado') AS negado,
 (SELECT COUNT(*) FROM llamadas_viaje WHERE operacion_id=o.id AND estado LIKE 'app_%') AS app,
 (SELECT COUNT(*) FROM llamadas_viaje WHERE operacion_id=o.id AND estado IN ('app_en_curso','app_terminada')) AS atendidas,
 EXISTS(SELECT 1 FROM mensajes_viaje m WHERE m.operacion_id=o.id AND m.de_usuario_id=a.conductor_id
 AND NOT EXISTS(SELECT 1 FROM mensajes_viaje r WHERE r.operacion_id=o.id AND r.de_usuario_id=o.cliente_id AND r.id>m.id)
 AND NOT EXISTS(SELECT 1 FROM mensajes_viaje previo WHERE previo.operacion_id=o.id AND previo.de_usuario_id=a.conductor_id AND previo.id<m.id)) AS silencio
 FROM operaciones o JOIN viajes v ON v.operacion_id=o.id JOIN asignaciones_operacion a ON a.operacion_id=o.id
 WHERE o.zona_id='VE-CAR-VALENCIA' AND o.tipo_operacion='viaje_pasajero' AND a.inicio>=datetime('now','-7 days')
 AND NOT EXISTS(SELECT 1 FROM asignaciones_operacion b WHERE b.operacion_id=o.id AND b.id<>a.id))
 SELECT COALESCE(SUM(reservaSms),0) reservas, COALESCE(SUM(salidaSms),0) envios,COUNT(*) aceptadas, COUNT(marcha) acercamientos,
 ROUND(AVG(strftime('%s',marcha)-strftime('%s',inicio))) segundos,
 COALESCE(SUM(silencio),0) sinRespuesta, COALESCE(SUM(negado),0) negados,
 COALESCE(SUM(app),0) llamadas, COALESCE(SUM(atendidas),0) aceptadasApp, COALESCE(SUM(intentos),0) marcador,
 COUNT(*) FILTER(WHERE estado='cancelado' AND llego_en IS NULL AND iniciado_en IS NULL) canceladas,
 COUNT(*) FILTER(WHERE estado='terminado') completadas FROM cohorte`,
    )
    .first();
}
async function modo(db: D1Database) {
  return (
    (
      await db
        .prepare("SELECT valor FROM config WHERE clave='contacto_valencia'")
        .first<{ valor: string }>()
    )?.valor ?? 'apagado'
  );
}
// Foto actual separada del histórico. No inferir la posición física de una marca de tiempo.
async function despachoValencia(db: D1Database) {
  const gps = await db
    .prepare(
      `WITH conectados AS (
    SELECT CASE WHEN lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180
      THEN unixepoch('now') - unixepoch(ubicacion_en) END AS edad
    FROM repartidores WHERE conectado=1 AND zona_id='VE-CAR-VALENCIA'
  ) SELECT COUNT(*) total, COUNT(*) FILTER(WHERE edad>=0 AND edad<180) vigente,
    COUNT(*) FILTER(WHERE edad>=180 AND edad<600) intermedia,
    COUNT(*) FILTER(WHERE edad>=600 AND edad<1200) antigua,
    COUNT(*) FILTER(WHERE edad>=1200) vencida,
    COUNT(*) FILTER(WHERE edad IS NULL OR edad<0) sinDato FROM conectados`,
    )
    .first();
  // La reoferta sobrescribe la fila. Contar el último intento de cada pareja, sin sumar reintentos como personas.
  const ofertas = await db
    .prepare(
      `SELECT o.servicio_id servicio,
    CASE WHEN f.creada_en>=datetime('now','-1 day') THEN 1 ELSE 0 END ultimoDia,
    COUNT(*) total,COUNT(*) FILTER(WHERE f.aviso_estado='enviado') enviados,
    COUNT(*) FILTER(WHERE f.aviso_estado='sin_telefono') sinRegistro,
    COUNT(*) FILTER(WHERE f.aviso_estado='no_enviado') fallidos,
    COUNT(*) FILTER(WHERE f.aviso_estado IS NULL) desconocidos,
    COUNT(*) FILTER(WHERE EXISTS (SELECT 1 FROM avisos_recibos ar
       WHERE ar.aviso_id='oferta:'||f.operacion_id||':'||f.conductor_id||':'||f.intentos AND ar.estado='entregado')) recibos,
    COUNT(f.vista_en) descargadas,COUNT(*) FILTER(WHERE f.estado='vencida') vencidas,
    COUNT(*) FILTER(WHERE f.estado='aceptada') aceptadas
    FROM operaciones o JOIN ofertas_operacion f ON f.operacion_id=o.id
    WHERE o.zona_id='VE-CAR-VALENCIA' AND o.tipo_operacion='viaje_pasajero'
      AND o.servicio_id IN ('moto','carro') AND f.creada_en>=datetime('now','-7 days')
    GROUP BY o.servicio_id,ultimoDia ORDER BY o.servicio_id,ultimoDia DESC`,
    )
    .all();
  const motivos = await db
    .prepare(
      `SELECT o.servicio_id servicio, json_extract(e.datos_json, '$.motivo') motivo,
    COUNT(DISTINCT o.id) viajes FROM operaciones o JOIN eventos_operacion e ON e.operacion_id=o.id
    WHERE o.zona_id='VE-CAR-VALENCIA' AND o.tipo_operacion='viaje_pasajero' AND o.servicio_id IN ('moto','carro')
    AND e.tipo='sin_oferta' AND e.creado_en>=datetime('now','-7 days') AND json_valid(e.datos_json)
    GROUP BY 1,2 ORDER BY 3 DESC`,
    )
    .all();
  const versiones = await db
    .prepare(
      `WITH participantes AS (
    SELECT cliente_id usuario, 'cliente' app FROM operaciones WHERE zona_id='VE-CAR-VALENCIA'
      AND tipo_operacion='viaje_pasajero' AND creado_en>=datetime('now','-7 days')
    UNION SELECT usuario_id, 'repartidor' FROM repartidores WHERE zona_id='VE-CAR-VALENCIA' AND conectado=1
  ) SELECT p.app, d.plataforma, CASE WHEN length(d.version) BETWEEN 1 AND 20 AND d.version NOT GLOB '*[^0-9.]*'
    THEN d.version ELSE NULL END version, COUNT(*) dispositivos FROM participantes p
    JOIN dispositivos d ON d.usuario_id=p.usuario AND d.app=p.app AND d.activo=1
    WHERE d.plataforma IN ('ios','android') GROUP BY 1,2,3 ORDER BY 4 DESC`,
    )
    .all();
  return { gps, ofertas: ofertas.results, motivos: motivos.results, versiones: versiones.results };
}
contacto.get('/admin/contacto-valencia', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  return c.json({
    modo: await modo(db),
    datos: await resumenValencia(db),
    despacho: await despachoValencia(db),
  });
});
contacto.put('/admin/contacto-valencia', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const entrada = await leerCuerpo(
    c,
    z.object({ modo: z.enum(['apagado', 'guia', 'directo']) }).strict(),
  );
  const antes = await modo(db);
  await db.batch([
    db
      .prepare(
        "INSERT INTO config(clave,valor) VALUES ('contacto_valencia',?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor, actualizado_en=datetime('now')",
      )
      .bind(entrada.modo),
    db
      .prepare(
        "INSERT INTO auditoria_admin(actor_id,accion,objeto,antes_json,despues_json) VALUES (?,'contacto_valencia.cambiar','config:contacto_valencia',?,?)",
      )
      .bind(admin.id, JSON.stringify({ modo: antes }), JSON.stringify(entrada)),
    ...(entrada.modo === 'directo'
      ? []
      : [db.prepare('UPDATE contacto_valencia SET permite=0 WHERE permite=1')]),
  ]);
  return c.json(entrada);
});
