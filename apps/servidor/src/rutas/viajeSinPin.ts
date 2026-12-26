import { Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../env';
import { reportarNoAbordo } from '../noAbordo';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { TEXTO_SIN_PIN } from '../viajeSinPinTextos';

/**
 * C-VIAJE-SIN-PIN: el viaje propio nace sin código en viajeCrear.
 *  - Sin código, el conductor marca «Llegué» y «Ya tengo al pasajero · Iniciar viaje». A más de 1 km
 *    del punto confirma que va con el pasajero (`conPasajero`) y, si el precio cambia, el pasajero lo
 *    acepta en su app (C-PIN-MATA-MAPA). Si marcó «Llegué» en la recogida, el precio no cambia y el
 *    pasajero contesta «¿Ya vas en el viaje?» (C-INICIO-IMPOSIBLE-DE-OLVIDAR). La alerta de inicio fuera del punto sigue.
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
export { MINUTOS_NO_ABORDO_DESPUES, noAbordoDelViaje } from '../noAbordo';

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
 * «No estoy en el vehículo»: el pasajero avisa que su viaje empezó sin él. Solo el dueño del viaje,
 * con el viaje en curso o hasta MINUTOS_NO_ABORDO_DESPUES minutos después de terminado. Un toque de más no duplica nada.
 */
viajeSinPin.post('/viajes/:id/no-estoy-en-el-vehiculo', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const id = c.req.param('id');
  await reportarNoAbordo(c.env, db, id, u.id);
  return c.json({ ok: true });
});
