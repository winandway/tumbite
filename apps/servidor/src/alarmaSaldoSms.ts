/**
 * C-ALARMA-SALDO-SMS (7 dic 2026) — todos los países. El proveedor de SMS de Venezuela se quedó sin
 * saldo y nadie se enteró en cuatro días. Ahora el equipo recibe un correo, uno solo al día.
 */
import { enviarCorreo } from './correo';
import type { Env } from './env';

const SIN_SALDO = /INSUFFICIENT_BALANCE|saldo insuficiente/i;

/** Un correo a cada administrador, una sola vez al día por cada clave. */
async function avisarUnaVezAlDia(
  env: Env,
  db: D1Database,
  clave: string,
  asunto: string,
  lineas: string[],
) {
  const hoy = new Date().toISOString().slice(0, 10);
  const r = await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor WHERE config.valor <> excluded.valor`,
    )
    .bind(clave, hoy)
    .run();
  if (!r.meta.changes) return;
  for (const para of (env.ADMIN_CORREOS ?? '').split(',').map((x) => x.trim()))
    if (para) await enviarCorreo(env, { de: 'avisos', para, asunto, texto: lineas.join('\n') });
}

export async function avisarSaldoSmsAgotado(env: Env, db: D1Database, causa: string) {
  if (!SIN_SALDO.test(causa)) return;
  await avisarUnaVezAlDia(
    env,
    db,
    'alarma_saldo_sms',
    'URGENTE: sin saldo para los SMS a Venezuela',
    [
      'SMS Masivo Venezuela respondió «saldo insuficiente».',
      'Mientras no se recargue, quien no tiene WhatsApp no recibe el código para confirmar su celular.',
      'Qué hacer: recargar saldo en la cuenta de SMS Masivo Venezuela.',
    ],
  );
}

/**
 * C-CELULAR-TRABADOS (7 dic 2026): al llegar al tope diario de códigos ya no se le pide el código a
 * nadie y las cuentas se acumulan sin confirmar, sin que se note. Se avisa antes, al 80 %.
 */
export async function avisarCodigosCercaDelTope(
  env: Env,
  db: D1Database,
  hoyVan: number,
  tope: number,
) {
  if (hoyVan < tope * 0.8) return;
  await avisarUnaVezAlDia(env, db, 'alarma_tope_codigos', 'Los códigos del día van por el 80 %', [
    `Van ${hoyVan} códigos de un máximo de ${tope} en 24 horas.`,
    'Al llegar al máximo, las cuentas nuevas entran sin confirmar su celular.',
    'Qué hacer: subir el tope diario de códigos.',
  ]);
}
