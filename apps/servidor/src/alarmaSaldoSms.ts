/**
 * C-ALARMA-SALDO-SMS (7 dic 2026) — todos los países. El proveedor de SMS de Venezuela se quedó sin
 * saldo y nadie se enteró en cuatro días. Ahora el equipo recibe un correo, uno solo al día.
 */
import { enviarCorreo } from './correo';
import type { Env } from './env';

const SIN_SALDO = /INSUFFICIENT_BALANCE|saldo insuficiente/i;

export async function avisarSaldoSmsAgotado(env: Env, db: D1Database, causa: string) {
  if (!SIN_SALDO.test(causa)) return;
  const hoy = new Date().toISOString().slice(0, 10);
  const r = await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES ('alarma_saldo_sms', ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor WHERE config.valor <> excluded.valor`,
    )
    .bind(hoy)
    .run();
  if (!r.meta.changes) return;
  for (const para of (env.ADMIN_CORREOS ?? '').split(',').map((x) => x.trim()))
    if (para)
      await enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: 'URGENTE: sin saldo para los SMS a Venezuela',
        texto: [
          'SMS Masivo Venezuela respondió «saldo insuficiente».',
          'Mientras no se recargue, quien no tiene WhatsApp no recibe el código para confirmar su celular.',
          'Qué hacer: recargar saldo en la cuenta de SMS Masivo Venezuela.',
        ].join('\n'),
      });
}
