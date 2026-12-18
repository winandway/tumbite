import { contarEnTodas } from './topesGlobales';
import { momentoEn } from '@tumbite/compartido';
import type { Env } from './env';
import { zonaRealSql } from './cuentaPais';
import { notificar } from './notificaciones';
import { enviarMensajeRegistro, leerAjustesRezagados } from './rezagados';
import { leerConfigRobot } from './robotIdentidad';
import { SQL_CUENTA_INTERNA } from './whatsappFalta';

/**
 * C-KYC-AUTO (11 dic 2026, orden de Richard por Gerencia) — todos los países. Los dos avisos que
 * acompañan a la verificación automática. Los dos corren en el reloj, cada hora, y solo escriben
 * cuando de verdad sale un aviso.
 *
 * 1. `avisarVencimientos`: la licencia y el seguro YA aprobados avisan antes de vencer, 30 y 7 días
 *    antes, una sola vez por documento y por plazo (`avisos_vencimiento`).
 * 2. `recordarSinEnviar`: quien empezó su registro y no envió nada (`kyc.estado = 'sin_enviar'`)
 *    recibe un aviso amable al día siguiente y otro a los 3 días. Nada más. Van por la misma pieza de
 *    los recordatorios de registro (`rezagados_mensajes`, paso «fotos»), así que comparten sus topes:
 *    uno cada 24 horas por persona, el tope por persona, el tope diario, el horario local, la baja y
 *    las cuentas nuestras fuera. En una zona con esos recordatorios ya encendidos no se suma otro.
 */

export const DIAS_AVISO_VENCE = [30, 7] as const;
/** Cuántos avisos de vencimiento salen por vuelta (cada uno, una escritura y un aviso). */
export const LOTE_VENCIMIENTOS = 50;
/** Cuántos recordatorios de «no enviaste nada» salen por vuelta. */
export const LOTE_RECORDATORIOS = 15;
/** Las horas desde que empezó para el primer y el segundo recordatorio, y la pausa entre los dos. */
export const HORAS_RECORDATORIO = [24, 72] as const;
export const HORAS_ENTRE_RECORDATORIOS = 48;

type Idioma = 'es' | 'en';

const fechaLarga = (iso: string, i: Idioma) =>
  new Intl.DateTimeFormat(i === 'en' ? 'en-US' : 'es-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** El texto del aviso de vencimiento. Puro (lleva su prueba). */
export function textoVence(que: 'licencia' | 'seguro', vence: string, dias: number, i: Idioma) {
  const cuando = fechaLarga(vence, i);
  if (i === 'en')
    return {
      titulo: que === 'licencia' ? 'Your license expires soon' : 'Your insurance expires soon',
      cuerpo: `Your ${que === 'licencia' ? 'driver’s license' : 'insurance'} expires on ${cuando} (${dias === 1 ? '1 day' : `${dias} days`} left). Renew it and send the new photo in “Your documents” in Divoox Driver to keep getting trips without a pause.`,
    };
  return {
    titulo: que === 'licencia' ? 'Tu licencia vence pronto' : 'Tu seguro vence pronto',
    cuerpo: `Tu ${que === 'licencia' ? 'licencia de conducir' : 'seguro'} vence el ${cuando} (${dias === 1 ? 'falta 1 día' : `faltan ${dias} días`}). Renuévalo y envía la foto nueva en «Tus papeles» de Divoox Driver para seguir recibiendo viajes sin pausa.`,
  };
}

const diasEntre = (desdeIso: string, hastaIso: string) =>
  Math.round(
    (Date.parse(`${hastaIso.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${desdeIso.slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );

/**
 * La licencia y el seguro aprobados que vencen dentro de 30 días avisan (el plazo de 30; dentro de
 * los últimos 7, el de 7). Devuelve cuántos avisos salieron.
 */
export async function avisarVencimientos(env: Env, db: D1Database, ahora = new Date()) {
  const cfg = await leerConfigRobot(db);
  if (!cfg.activo || !cfg.avisosVencimiento) return 0;
  const hoy = ahora.toISOString().slice(0, 10);
  const plazo = (col: string) =>
    `CASE WHEN date(${col}) <= date(?1, '+${DIAS_AVISO_VENCE[1]} days') THEN ${DIAS_AVISO_VENCE[1]} ELSE ${DIAS_AVISO_VENCE[0]} END`;
  const porVencer = (col: string, doc: string) =>
    `${col} IS NOT NULL AND date(${col}) > date(?1) AND date(${col}) <= date(?1, '+${DIAS_AVISO_VENCE[0]} days')
     AND NOT EXISTS (SELECT 1 FROM avisos_vencimiento a WHERE a.documento_id = ${doc} AND a.dias = ${plazo(col)})`;
  const { results } = await db
    .prepare(
      `SELECT cd.id AS doc, cd.conductor_id AS id, 'licencia' AS que, date(cd.vence_en) AS vence,
              ${plazo('cd.vence_en')} AS dias
         FROM conductor_documentos cd JOIN usuarios u ON u.id = cd.conductor_id
        WHERE cd.estado = 'aprobado' AND cd.tipo IN ('licencia_moto', 'licencia_conducir')
          AND u.activo = 1 AND ${porVencer('cd.vence_en', 'cd.id')}
       UNION ALL
       SELECT vd.id, v.conductor_id, 'seguro', date(vd.vence_en), ${plazo('vd.vence_en')}
         FROM vehiculo_documentos vd JOIN vehiculos v ON v.id = vd.vehiculo_id
         JOIN usuarios u ON u.id = v.conductor_id
        WHERE vd.estado = 'aprobado' AND vd.tipo = 'seguro' AND v.estado != 'retirado'
          AND u.activo = 1 AND ${porVencer('vd.vence_en', 'vd.id')}
        LIMIT ${LOTE_VENCIMIENTOS}`,
    )
    .bind(hoy)
    .all<{ doc: string; id: string; que: 'licencia' | 'seguro'; vence: string; dias: number }>();
  let enviados = 0;
  for (const r of results) {
    // Se aparta ANTES de avisar: dos vueltas a la vez no mandan dos veces el mismo aviso.
    const aparto = await db
      .prepare(
        'INSERT OR IGNORE INTO avisos_vencimiento (documento_id, dias, conductor_id) VALUES (?, ?, ?)',
      )
      .bind(r.doc, r.dias, r.id)
      .run();
    if (!aparto.meta.changes) continue;
    const faltan = diasEntre(hoy, r.vence);
    try {
      await notificar(env, db, { id: r.id, app: 'repartidor' }, (i) => ({
        ...textoVence(r.que, r.vence, faltan, i === 'en' ? 'en' : 'es'),
        datos: { tipo: 'papeles', documento: r.que },
      }));
      enviados += 1;
    } catch (e) {
      console.error('vencimientos: no se pudo avisar', r.id, r.que, String(e));
    }
  }
  return enviados;
}

/** Los textos del recordatorio amable (1.º y 2.º). Puros. */
export function textoRecordatorio(numero: number, nombre: string, i: Idioma) {
  const n = nombre.trim().split(/\s+/)[0] ?? '';
  if (i === 'en')
    return numero === 1
      ? {
          titulo: 'You’re almost ready to start',
          cuerpo: `${n ? `${n}, you` : 'You'} started signing up for Divoox Driver and only your photos are missing. Tap “Your documents”: it takes a few minutes.`,
        }
      : {
          titulo: 'Can we help you finish?',
          cuerpo:
            'Your photos are still pending in Divoox Driver. Tap “Your documents” to finish them. If something is stopping you, write to us in the help chat.',
        };
  return numero === 1
    ? {
        titulo: 'Te falta poco para empezar',
        cuerpo: `${n ? `${n}, empezaste` : 'Empezaste'} tu registro en Divoox Driver y solo faltan tus fotos. Toca «Tus papeles»: son pocos minutos.`,
      }
    : {
        titulo: '¿Te ayudamos a terminar?',
        cuerpo:
          'Tus fotos siguen pendientes en Divoox Driver. Toca «Tus papeles» para terminarlas. Si algo no te deja avanzar, escríbenos por el chat de ayuda.',
      };
}

const horasEntre = (desde: string, ahora: Date) =>
  (ahora.getTime() - Date.parse(`${desde.replace(' ', 'T')}Z`)) / 3_600_000;

/**
 * Qué recordatorio le toca (1 o 2) o por qué no le toca ninguno. Pura (lleva su prueba). `previos` =
 * los recordatorios automáticos que ya recibió (de este aviso o de los recordatorios de registro).
 */
export function recordatorioQueToca(d: {
  horasDesdeQueEmpezo: number;
  /** Cuántos recordatorios de fotos ya recibió y hace cuántas horas el último automático. */
  deFotos: number;
  enTotal: number;
  horasDelUltimo: number | null;
  minutosLocales: number;
  horaDesde: number;
  horaHasta: number;
  topePorPersona: number;
}): 1 | 2 | 'ya_los_dos' | 'aun_no' | 'ya_hoy' | 'tope_persona' | 'fuera_de_horario' {
  if (d.deFotos >= HORAS_RECORDATORIO.length) return 'ya_los_dos';
  if (d.enTotal >= d.topePorPersona) return 'tope_persona';
  const toca = d.deFotos === 0 ? 1 : 2;
  if (d.horasDesdeQueEmpezo < HORAS_RECORDATORIO[toca - 1]!) return 'aun_no';
  if (d.horasDelUltimo !== null) {
    if (d.horasDelUltimo < 24) return 'ya_hoy';
    if (toca === 2 && d.horasDelUltimo < HORAS_ENTRE_RECORDATORIOS) return 'aun_no';
  }
  if (d.minutosLocales < d.horaDesde * 60 || d.minutosLocales >= d.horaHasta * 60)
    return 'fuera_de_horario';
  return toca;
}

/**
 * La vuelta de los recordatorios a quien empezó y no envió nada. Devuelve cuántas personas recibieron
 * uno. Apagado, solo lee su interruptor.
 */
export async function recordarSinEnviar(env: Env, db: D1Database, ahora = new Date()) {
  const cfg = await leerConfigRobot(db);
  if (!cfg.activo || !cfg.recordatorios) return 0;
  const a = await leerAjustesRezagados(db);
  // Donde los recordatorios de registro ya están encendidos, esa pieza es la que le escribe.
  const conRezagados = Object.entries(a.zonas)
    .filter(([, m]) => m === 'encendido')
    .map(([z]) => z);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, u.idioma, u.correo_confirmado_en AS confirmado,
              COALESCE(z.zona_horaria, 'America/Caracas') AS zona_horaria,
              COALESCE((SELECT MIN(f.creado_en) FROM verificacion_fotos f WHERE f.conductor_id = u.id),
                       u.creado_en) AS desde
         FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = ${zonaRealSql()}
        WHERE k.estado = 'sin_enviar' AND u.rol = 'repartidor' AND u.activo = 1
          AND NOT ${SQL_CUENTA_INTERNA('u')}
          AND NOT EXISTS (SELECT 1 FROM rezagados_bajas b WHERE b.usuario_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM vehiculos v WHERE v.conductor_id = u.id AND v.estado = 'en_revision')
          AND NOT EXISTS (SELECT 1 FROM conductor_documentos c WHERE c.conductor_id = u.id AND c.estado = 'pendiente')
          AND COALESCE(z.id, '') NOT IN (SELECT value FROM json_each(?))
          AND u.creado_en <= datetime(?, '-${HORAS_RECORDATORIO[0]} hours')
        ORDER BY u.creado_en DESC LIMIT 200`,
    )
    .bind(JSON.stringify(conRezagados), ahora.toISOString().slice(0, 19).replace('T', ' '))
    .all<{
      id: string;
      nombre: string;
      telefono: string | null;
      idioma: string | null;
      confirmado: string | null;
      zona_horaria: string;
      desde: string;
    }>();
  if (!results.length) return 0;
  const ids = results.map((r) => r.id);
  // Lo automático que ya recibió cada uno (un recordatorio = una persona, un paso y un número) y lo
  // que salió hoy entre todos (el tope diario compartido). WhatsApp y los avisos al equipo no cuentan.
  const CANALES = "canal IN ('correo', 'sms', 'aviso')";
  const [suyos, hoy] = await Promise.all([
    db
      .prepare(
        `SELECT usuario_id AS id, paso, numero, MAX(creado_en) AS en FROM rezagados_mensajes
          WHERE origen = 'auto' AND ${CANALES} AND usuario_id IN (SELECT value FROM json_each(?))
          GROUP BY usuario_id, paso, numero`,
      )
      .bind(JSON.stringify(ids))
      .all<{ id: string; paso: string; numero: number; en: string }>(),
    // C-TOPES-DE-ENVIO-GLOBALES: el tope del día cuenta los recordatorios de todos los estados.
    contarEnTodas(
      env,
      db,
      `SELECT COUNT(*) AS n FROM (SELECT DISTINCT usuario_id, paso, numero FROM rezagados_mensajes
        WHERE origen = 'auto' AND ${CANALES} AND creado_en >= datetime(?, 'start of day'))`,
      ahora.toISOString().slice(0, 19).replace('T', ' '),
    ).then((n) => ({ n })),
  ]);
  const previos = new Map<string, { paso: string; en: string }[]>();
  for (const s of suyos.results) previos.set(s.id, [...(previos.get(s.id) ?? []), s]);
  let quedanHoy = a.topeDiario - Number(hoy?.n ?? 0);
  let enviados = 0;
  for (const r of results) {
    if (quedanHoy <= 0 || enviados >= LOTE_RECORDATORIOS) break;
    const p = previos.get(r.id) ?? [];
    const ultimo =
      p
        .map((x) => x.en)
        .sort()
        .at(-1) ?? null;
    const toca = recordatorioQueToca({
      horasDesdeQueEmpezo: horasEntre(r.desde, ahora),
      deFotos: p.filter((x) => x.paso === 'fotos').length,
      enTotal: p.length,
      horasDelUltimo: ultimo ? horasEntre(ultimo, ahora) : null,
      minutosLocales: momentoEn(r.zona_horaria, ahora).minutos,
      horaDesde: a.horaDesde,
      horaHasta: a.horaHasta,
      topePorPersona: a.topePorPersona,
    });
    if (toca !== 1 && toca !== 2) continue;
    const idioma: Idioma = r.idioma === 'en' ? 'en' : 'es';
    const t = textoRecordatorio(toca, r.nombre, idioma);
    const saludo = idioma === 'en' ? 'This is Camila, from Divoox.' : 'Soy Camila, de Divoox.';
    try {
      await enviarMensajeRegistro(env, db, {
        usuarioId: r.id,
        rol: 'repartidor',
        nombre: r.nombre,
        telefono: r.telefono,
        idioma,
        paso: 'fotos',
        // A un correo sin confirmar no se le escribe: solo el aviso de la app, en su propio aparato.
        canales: r.confirmado ? ['correo', 'aviso'] : ['aviso'],
        origen: 'auto',
        numero: toca,
        asunto: t.titulo,
        texto: `${saludo} ${t.cuerpo}`,
        sms: '',
        aviso: (i) => textoRecordatorio(toca, r.nombre, i),
      });
      enviados += 1;
      quedanHoy -= 1;
    } catch (e) {
      console.error('recordatorio sin enviar: no salió', r.id, String(e));
    }
  }
  return enviados;
}
