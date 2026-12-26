import type { Env } from './env';
import { revisarCobroTrasReporte } from './cobroEnRevision';
import { notificar } from './notificaciones';
import { alerta } from './regalosDivoox';
import { ErrorDatos } from './validar';
import { TEXTO_SIN_PIN } from './viajeSinPinTextos';

/**
 * C-VIAJE-SIN-PIN: «No estoy en el vehículo» (o «Mi pasajero no está en el vehículo», quien pidió para
 * otra persona). Lo usan su propio botón y el «No» de «¿Ya vas en el viaje?».
 */

/**
 * [INF] Minutos después de terminado en que el pasajero todavía puede avisar que no iba (umbral nuestro,
 * de arranque). Un viaje falso termina en segundos: con el botón solo «en curso» nadie llegaba a tocarlo.
 */
export const MINUTOS_NO_ABORDO_DESPUES = 30;

/** ¿El viaje (`v`) está en curso o terminó hace poco? */
export const SQL_PUEDE_REPORTAR = `(v.estado = 'en_curso' OR (v.estado = 'terminado'
  AND v.terminado_en >= datetime('now', '-${MINUTOS_NO_ABORDO_DESPUES} minutes')))`;

/**
 * Lo que la app del pasajero necesita para «No estoy en el vehículo», con el viaje en curso o recién
 * terminado: si lo puede avisar (en su viaje o en el que pidió para otra persona; no en el de un menor,
 * que empieza con su código) y si ya lo avisó. `null`: no es el momento. Una sola lectura.
 */
export async function noAbordoDelViaje(
  db: D1Database,
  id: string,
): Promise<{ puede: boolean; reportado: boolean } | null> {
  const f = await db
    .prepare(
      `SELECT v.menor_nombre IS NULL AS puede, ${SQL_PUEDE_REPORTAR} AS toca,
              EXISTS (SELECT 1 FROM reportes_no_abordo r WHERE r.operacion_id = v.operacion_id) AS reportado
         FROM viajes v WHERE v.operacion_id = ?`,
    )
    .bind(id)
    .first<{ puede: number; toca: number | null; reportado: number }>();
  if (Number(f?.toca ?? 0) !== 1) return null;
  return { puede: Number(f?.puede ?? 0) === 1, reportado: Number(f?.reportado ?? 0) === 1 };
}

/**
 * Lo mismo, para lo que la app MUESTRA. Quien ya contestó «Sí, voy en el viaje» no vuelve a ver «¿Tu
 * viaje empezó sin ti?» en ese viaje (26 dic 2026): si algo no estuvo bien, lo dice por «Ayuda con este
 * viaje». Solo se esconde: `reportarNoAbordo` lo sigue aceptando. Quien no contestó la ve hasta el plazo.
 */
export async function noAbordoParaMostrar(db: D1Database, id: string) {
  const momento = await noAbordoDelViaje(db, id);
  if (!momento || momento.reportado) return momento;
  const dijoSi = await db
    .prepare(
      `SELECT 1 AS si FROM inicios_viaje
        WHERE operacion_id = ? AND precio_estado = 'aceptado' AND total_nuevo IS NULL`,
    )
    .bind(id)
    .first<{ si: number }>();
  return dijoSi ? null : momento;
}

/** El aviso del pasajero: el reporte, la alerta, el conductor y el cobro a revisión. No se duplica. */
export async function reportarNoAbordo(env: Env, db: D1Database, id: string, clienteId: string) {
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, o.tipo_operacion, v.pasajero_nombre FROM operaciones o
           JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      tipo_operacion: string;
      pasajero_nombre: string | null;
    }>();
  if (!v || v.cliente_id !== clienteId || v.tipo_operacion !== 'viaje_pasajero')
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const momento = await noAbordoDelViaje(db, id);
  if (!momento) {
    const antes = await db
      .prepare("SELECT estado = 'terminado' AS fin FROM viajes WHERE operacion_id = ?")
      .bind(id)
      .first<{ fin: number }>();
    throw new ErrorDatos(
      Number(antes?.fin) === 1 ? TEXTO_SIN_PIN.yaPasoElPlazo : TEXTO_SIN_PIN.noEmpezo,
      undefined,
      409,
    );
  }
  if (!momento.puede) throw new ErrorDatos(TEXTO_SIN_PIN.deMenor, undefined, 409);
  const r = await db
    .prepare(
      `INSERT INTO reportes_no_abordo (operacion_id, cliente_id, conductor_id) VALUES (?, ?, ?)
         ON CONFLICT(operacion_id) DO NOTHING`,
    )
    .bind(id, clienteId, v.conductor_id)
    .run();
  // C-INICIO-IMPOSIBLE-DE-OLVIDAR: «terminar» pudo cerrar la cuenta justo antes de este aviso. Se mira
  // DESPUÉS de guardar el reporte: si ya terminó, el cobro pasa a revisión aquí; si no, lo hace el cierre.
  const ahora = await db
    .prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
    .bind(id)
    .first<{ estado: string }>();
  if (ahora?.estado === 'terminado') await revisarCobroTrasReporte(db, id);
  if ((r.meta?.changes ?? 0) === 0) return;
  await alerta(db, {
    tipo: 'pasajero_no_abordo',
    operacionId: id,
    clienteId,
    conductorId: v.conductor_id,
    detalle: v.pasajero_nombre
      ? 'Quien pidió el viaje para otra persona avisó que empezó sin ella («Mi pasajero no está en el vehículo»). El cobro de este viaje queda en revisión.'
      : 'El pasajero avisó desde su app que el viaje empezó sin él («No estoy en el vehículo»). El cobro de este viaje queda en revisión.',
  }).catch((e: unknown) => console.error('viaje-sin-pin: alerta', id, e));
  if (!v.conductor_id) return;
  await notificar(env, db, { id: v.conductor_id, app: 'repartidor' }, (i) =>
    i === 'en'
      ? {
          titulo: 'Your rider says they’re not in the vehicle',
          cuerpo:
            'If your rider isn’t with you, contact them through the app chat. Divoox Support is reviewing this trip.',
          datos: { tipo: 'viaje', viajeId: id },
        }
      : {
          titulo: 'Tu pasajero dice que no está en el vehículo',
          cuerpo:
            'Si tu pasajero no va contigo, escríbele por el chat del viaje. El equipo de soporte de Divoox está revisando este viaje.',
          datos: { tipo: 'viaje', viajeId: id },
        },
  ).catch((e: unknown) => console.error('viaje-sin-pin: aviso al conductor', id, e));
}
