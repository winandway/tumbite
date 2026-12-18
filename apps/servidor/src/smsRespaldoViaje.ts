import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from './env';
import { type Variables, base, exigir } from './sesion';
import { enviarSms } from './sms';
import { leerCuerpo } from './validar';

/**
 * C-SMS-RESPALDO-VIAJE (16 dic 2026, Richard por Gerencia, tras dos conductores que no pudieron
 * comunicarse con el pasajero). Cuando el conductor le escribe por el chat del viaje o marca «Llegué»
 * y el aviso NO llegó a ningún teléfono del pasajero (sin la app con avisos ni aviso web), sale un SMS
 * corto con el enlace que abre ese viaje. En la semana del 9 al 16 dic, 36 de 90 pasajeros no tenían
 * ningún canal de aviso (ficha docs/investigaciones-rea/2026-12-16-contacto-conductor-cliente.md).
 *
 * Topes: uno por viaje y motivo (la fila se reserva ANTES de mandar: nunca dos) y como mucho
 * TOPE_RESPALDO_PERSONA_DIA por persona en 24 h. Además, los de siempre de `enviarSms`: casilla de
 * SMS de la persona (C-SMS-CONSENTIMIENTO), tope diario y compuerta de textos de SMS Masivo
 * (C-SMS-VENEZUELA). Interruptor en Configuración («SMS de respaldo del viaje», encendido de fábrica).
 * Nunca frena el chat ni el paso del viaje.
 */
export type MotivoRespaldo = 'mensaje' | 'llego';
export const CLAVE_SMS_RESPALDO = 'sms_respaldo_viaje';
export const TOPE_RESPALDO_PERSONA_DIA = 3;

const sitio = (env: Pick<Env, 'SITIO_URL'>) =>
  (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');

/** El enlace que abre ese viaje en la app Divoox (o en la web), con el chat abierto si escribieron. */
export const enlaceRespaldo = (env: Pick<Env, 'SITIO_URL'>, id: string, motivo: MotivoRespaldo) =>
  `${sitio(env)}/app/ride?viaje=${id}${motivo === 'mensaje' ? '&chat=1' : ''}`;

/** Texto corto, sin acentos ni montos, en un solo SMS (el enlace va al final). */
export function textoRespaldo(
  motivo: MotivoRespaldo,
  idioma: 'es' | 'en',
  enlace: string,
  /** C-LLEGUE-LEJOS-HONESTO: «Llegué» tocado lejos del punto: no se dice que llegó. */
  lejos = false,
) {
  if (motivo === 'llego' && lejos)
    return idioma === 'en'
      ? `Divoox: your driver says they arrived but looks far from your pickup point. Open your ride: ${enlace}`
      : `Divoox: tu conductor dice que llego pero se ve lejos de tu punto. Abre tu viaje: ${enlace}`;
  if (idioma === 'en')
    return motivo === 'mensaje'
      ? `Divoox: your driver sent you a message. Open your ride: ${enlace}`
      : `Divoox: your driver has arrived at the pickup point. Open your ride: ${enlace}`;
  return motivo === 'mensaje'
    ? `Divoox: tu conductor te escribio. Abre tu viaje: ${enlace}`
    : `Divoox: tu conductor llego al punto de recogida. Abre tu viaje: ${enlace}`;
}

/** ¿Está encendido? Sin fila, encendido (Richard lo pidió); ante un error de lectura, no se manda. */
export async function respaldoEncendido(db: D1Database): Promise<boolean> {
  try {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_SMS_RESPALDO)
      .first<{ valor: string }>();
    return f?.valor !== 'apagado';
  } catch (e) {
    console.error('sms de respaldo: no se pudo leer el interruptor', String(e));
    return false;
  }
}

/**
 * Manda el SMS de respaldo si el aviso no llegó a ningún teléfono (`avisosEntregados` = 0).
 * Devuelve si salió. Nunca lanza.
 */
export async function smsDeRespaldoViaje(
  env: Env,
  db: D1Database,
  a: {
    operacionId: string;
    pasajeroId: string;
    motivo: MotivoRespaldo;
    avisosEntregados: number;
    lejos?: boolean;
  },
): Promise<boolean> {
  try {
    if (a.avisosEntregados > 0) return false;
    if (!(await respaldoEncendido(db))) return false;
    const u = await db
      .prepare('SELECT telefono, idioma FROM usuarios WHERE id = ?')
      .bind(a.pasajeroId)
      .first<{ telefono: string | null; idioma: string | null }>();
    if (!u?.telefono) return false;
    // Freno diario por persona (cuenta lo reservado en 24 h, haya salido o no).
    const hoy = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM sms_respaldo_viaje WHERE usuario_id = ? AND creado_en > datetime('now', '-1 day')",
      )
      .bind(a.pasajeroId)
      .first<{ n: number }>();
    if (Number(hoy?.n ?? 0) >= TOPE_RESPALDO_PERSONA_DIA) return false;
    // Uno por viaje y motivo: la llave reserva el envío antes de mandarlo.
    const reserva = await db
      .prepare(
        'INSERT OR IGNORE INTO sms_respaldo_viaje (operacion_id, motivo, usuario_id) VALUES (?, ?, ?)',
      )
      .bind(a.operacionId, a.motivo, a.pasajeroId)
      .run();
    if (!reserva.meta.changes) return false;
    const idioma = u.idioma === 'en' ? 'en' : 'es';
    const salio = await enviarSms(env, db, {
      usuarioId: a.pasajeroId,
      pedidoId: null,
      tipo: `viaje_respaldo_${a.motivo}`,
      telefono: u.telefono,
      texto: textoRespaldo(
        a.motivo,
        idioma,
        enlaceRespaldo(env, a.operacionId, a.motivo),
        a.lejos === true,
      ),
    });
    if (salio)
      await db
        .prepare('UPDATE sms_respaldo_viaje SET enviado = 1 WHERE operacion_id = ? AND motivo = ?')
        .bind(a.operacionId, a.motivo)
        .run();
    return salio;
  } catch (e) {
    console.error('sms de respaldo del viaje', a.operacionId, String(e));
    return false;
  }
}

// ---------------------------------------------------------------- el interruptor (Configuración)

export const smsRespaldoRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

smsRespaldoRutas.get('/admin/sms-respaldo-viaje', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [encendido, dia] = await Promise.all([
    respaldoEncendido(db),
    db
      .prepare(
        "SELECT COUNT(*) AS reservados, COALESCE(SUM(enviado), 0) AS enviados FROM sms_respaldo_viaje WHERE creado_en > datetime('now', '-1 day')",
      )
      .first<{ reservados: number; enviados: number }>(),
  ]);
  return c.json({
    encendido,
    topePersonaDia: TOPE_RESPALDO_PERSONA_DIA,
    enviados24h: Number(dia?.enviados ?? 0),
    sinEnviar24h: Number(dia?.reservados ?? 0) - Number(dia?.enviados ?? 0),
  });
});

smsRespaldoRutas.put('/admin/sms-respaldo-viaje', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const { encendido } = await leerCuerpo(c, z.object({ encendido: z.boolean() }));
  const antes = await respaldoEncendido(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_SMS_RESPALDO, encendido ? 'encendido' : 'apagado'),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'sms_respaldo_viaje.cambiar',
        `config:${CLAVE_SMS_RESPALDO}`,
        JSON.stringify({ encendido: antes }),
        JSON.stringify({ encendido }),
      ),
  ]);
  return c.json({ encendido });
});
