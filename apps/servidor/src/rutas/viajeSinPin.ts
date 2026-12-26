import { Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { alerta } from '../regalosDivoox';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { TEXTO_SIN_PIN } from '../viajeSinPinTextos';

/**
 * C-VIAJE-SIN-PIN: el viaje propio nace sin código en viajeCrear.
 *  - Sin código, el conductor marca «Llegué» y «Ya tengo al pasajero · Iniciar viaje». A más de 1 km
 *    del punto confirma que va con el pasajero (`conPasajero`) y, si el precio cambia, el pasajero lo
 *    acepta en su app (C-PIN-MATA-MAPA). La alerta de inicio fuera del punto sigue.
 *  - Al empezar, el pasajero puede avisar «No estoy en el vehículo»: queda el reporte, la alerta al
 *    equipo, el aviso al conductor, y el dinero de Divoox del viaje va a revisión (C-REGALO-VIAJE-REAL).
 *  - Desde el 26 dic 2026 (orden de Richard) el viaje para otra persona tampoco lleva código: quien
 *    pidió avisa «Mi pasajero no está en el vehículo» por esta misma ruta.
 *  - Única excepción: el viaje de un menor (C-VIAJES-FIJOS) conserva su código, por protección del
 *    niño. Los envíos, paquetes y Flex conservan su código de entrega.
 */
export const viajeSinPin = new Hono<{ Bindings: Env; Variables: Variables }>();

export const MODOS_CODIGO_VIAJE = ['apagado', 'siempre', 'noche'] as const;
export type ModoCodigoViaje = (typeof MODOS_CODIGO_VIAJE)[number];

/** El 409 de «Iniciar» lejos del punto sin código: Driver pregunta si el pasajero va con él. */
export const CODIGO_CONFIRMAR_LEJOS = 'CONFIRMAR_LEJOS';
export const CONFIRMAR_LEJOS = TEXTO_SIN_PIN.confirmarLejos;
export const PRIMERO_LLEGUE = TEXTO_SIN_PIN.primeroLlegue;

/**
 * Lo que la app del pasajero necesita para «No estoy en el vehículo», con el viaje en curso: si lo
 * puede avisar (en su viaje o en el que pidió para otra persona; no en el de un menor, que empieza
 * con su código) y si ya lo avisó. Una sola lectura.
 */
export async function noAbordoDelViaje(
  db: D1Database,
  id: string,
): Promise<{ puede: boolean; reportado: boolean }> {
  const f = await db
    .prepare(
      `SELECT v.menor_nombre IS NULL AS puede,
              EXISTS (SELECT 1 FROM reportes_no_abordo r WHERE r.operacion_id = v.operacion_id) AS reportado
         FROM viajes v WHERE v.operacion_id = ?`,
    )
    .bind(id)
    .first<{ puede: number; reportado: number }>();
  return { puede: Number(f?.puede ?? 0) === 1, reportado: Number(f?.reportado ?? 0) === 1 };
}

viajeSinPin.get('/cuentas/codigo-viaje', async (c) => {
  exigir(c);
  return c.json({ modo: 'apagado' });
});

// Compatibilidad con versiones que aún muestran el interruptor.
viajeSinPin.put('/cuentas/codigo-viaje', limiteIntentos(20, 60_000), async (c) => {
  exigir(c);
  const d = await leerCuerpo(c, z.object({ modo: z.enum(MODOS_CODIGO_VIAJE) }));
  if (d.modo !== 'apagado') throw new ErrorDatos(TEXTO_SIN_PIN.sinInterruptor, 'modo', 409);
  return c.json({ modo: d.modo });
});

/**
 * «No estoy en el vehículo»: el pasajero avisa que su viaje empezó sin él. Solo el dueño del viaje y
 * con el viaje en curso. Un toque de más no duplica nada.
 */
viajeSinPin.post('/viajes/:id/no-estoy-en-el-vehiculo', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, o.tipo_operacion, v.estado, v.pasajero_nombre FROM operaciones o
           JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      tipo_operacion: string;
      estado: string;
      pasajero_nombre: string | null;
    }>();
  if (!v || v.cliente_id !== u.id || v.tipo_operacion !== 'viaje_pasajero')
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (v.estado !== 'en_curso') throw new ErrorDatos(TEXTO_SIN_PIN.noEmpezo, undefined, 409);
  if (!(await noAbordoDelViaje(db, id)).puede)
    throw new ErrorDatos(TEXTO_SIN_PIN.deMenor, undefined, 409);
  const r = await db
    .prepare(
      `INSERT INTO reportes_no_abordo (operacion_id, cliente_id, conductor_id) VALUES (?, ?, ?)
         ON CONFLICT(operacion_id) DO NOTHING`,
    )
    .bind(id, u.id, v.conductor_id)
    .run();
  if ((r.meta?.changes ?? 0) > 0) {
    await alerta(db, {
      tipo: 'pasajero_no_abordo',
      operacionId: id,
      clienteId: u.id,
      conductorId: v.conductor_id,
      detalle: v.pasajero_nombre
        ? 'Quien pidió el viaje para otra persona avisó que empezó sin ella («Mi pasajero no está en el vehículo»). El dinero de Divoox de este viaje queda en revisión.'
        : 'El pasajero avisó desde su app que el viaje empezó sin él («No estoy en el vehículo»). El dinero de Divoox de este viaje queda en revisión.',
    }).catch((e: unknown) => console.error('viaje-sin-pin: alerta', id, e));
    if (v.conductor_id)
      await notificar(c.env, db, { id: v.conductor_id, app: 'repartidor' }, (i) =>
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
  return c.json({ ok: true });
});
