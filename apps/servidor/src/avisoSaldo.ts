import { formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { notificar } from './notificaciones';

/**
 * Tramo 1 (orden de Richard, 23 nov 2026) — todos los países. Cuando al conductor se le recarga saldo
 * por CUALQUIER vía (código, tarjeta, agente, la carga manual del equipo o un regalo de Divoox), le
 * llega un aviso al celular. En la campana de Driver sale también (la lista la arma
 * `GET /datos/repartidor/avisos` con lo acreditado en `libro`). Nunca frena la recarga: si el aviso
 * falla, queda en el registro de errores.
 */
export const CONCEPTOS_RECARGA = [
  'recarga_codigo',
  'recarga_stripe',
  'recarga_agente',
  'carga_manual',
  'carga_regalo_nuevo',
  'carga_diferencia_bienvenida',
  'carga_regalo_a_saldo',
] as const;

export async function avisarSaldoRecargado(
  env: Env | undefined,
  db: D1Database,
  conductorId: string,
  monto: number,
  moneda: string,
  /** C-REGALO-ARRANQUE-SIN-SALDO: el regalo de arranque se dice como regalo. */
  regalo = false,
  /** 0.46: la referencia de la carga (el WhatsApp «saldo cargado» sale una vez por carga). */
  referencia?: string,
) {
  if (!env || !(monto > 0)) return;
  try {
    await notificar(env, db, { id: conductorId, app: 'repartidor' }, (i) => ({
      titulo: regalo
        ? i === 'en'
          ? `We gave you ${formatearMonto(monto, moneda, 'en')} in balance`
          : `Te regalamos ${formatearMonto(monto, moneda, 'es')} de saldo`
        : i === 'en'
          ? 'Balance added'
          : 'Te recargamos saldo',
      cuerpo: regalo
        ? i === 'en'
          ? 'It is your Divoox starter gift. Use it for your first trips: open Divoox Driver and swipe to go online.'
          : 'Es tu regalo de arranque de Divoox. Úsalo en tus primeras carreras: abre Divoox Driver y desliza para conectarte.'
        : i === 'en'
          ? `${formatearMonto(monto, moneda, 'en')} was added to your balance. You can now get trips.`
          : `Se acreditaron ${formatearMonto(monto, moneda, 'es')} a tu saldo. Ya puedes recibir carreras.`,
      datos: { tipo: 'saldo_recargado' },
      // C-SONIDOS-PROPIOS: el dinero suena a dinero.
      canal: 'dinero',
    }));
  } catch (e) {
    console.error('saldo: no salió el aviso de recarga', String(e));
  }
  // 0.46 (30 nov 2026): también por WhatsApp, con el saldo que le queda.
  const { whatsappSaldoCargado } = await import('./avisosWhatsappPasos');
  await whatsappSaldoCargado(env, db, {
    usuarioId: conductorId,
    monto,
    moneda,
    por: regalo ? 'regalo' : 'recarga',
    referencia: referencia ?? `${conductorId}:${Date.now()}`,
  });
}
