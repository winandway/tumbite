import { Hono } from 'hono';
import { z } from 'zod';
import { esDeNoche } from '@tumbite/compartido';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { alerta } from '../regalosDivoox';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-VIAJE-SIN-PIN (21 dic 2026, orden directa de Richard; todos los países, Moto, Carro y todo viaje
 * de pasajeros). Sus palabras: «quiero eliminar el código que el cliente le da a la persona… La clave
 * sería yo mismo dándole al botón, ya tengo el pasajero… vamos a ponerlo opcional. Cuando él nace, la
 * cuenta nace sin pin». El código pedía mucho: gente molesta, códigos errados y viajes trabados.
 *
 * Como «Verify your rides» de Uber (ficha docs/investigaciones-rea/2026-12-21-viaje-sin-pin.md):
 *  - El código es una opción del cliente, en su perfil: «en todos mis viajes» o «solo de noche» (9 p. m.
 *    a 6 a. m. en la hora de la ciudad). Sin fila en `codigo_viaje_cliente`, apagado: así nacen las
 *    cuentas y así quedaron las que ya existían, sin ningún aviso.
 *  - Sin código, el conductor marca «Llegué» y «Ya tengo al pasajero · Iniciar viaje». A más de 1 km
 *    del punto confirma que va con el pasajero (`conPasajero`) y, si el precio cambia, el pasajero lo
 *    acepta en su app (C-PIN-MATA-MAPA). La alerta de inicio fuera del punto sigue.
 *  - Al empezar, el pasajero puede avisar «No estoy en el vehículo»: queda el reporte, la alerta al
 *    equipo, el aviso al conductor, y el dinero de Divoox del viaje va a revisión (C-REGALO-VIAJE-REAL).
 *  - Siguen con código siempre: el viaje para otra persona (C-VIAJE-TERCERO) y el de un menor
 *    (C-VIAJES-FIJOS): quien va en el vehículo no es el dueño de la cuenta. Los envíos, paquetes y
 *    Flex conservan su código de entrega.
 */
export const viajeSinPin = new Hono<{ Bindings: Env; Variables: Variables }>();

export const MODOS_CODIGO_VIAJE = ['apagado', 'siempre', 'noche'] as const;
export type ModoCodigoViaje = (typeof MODOS_CODIGO_VIAJE)[number];

/** El 409 de «Iniciar» lejos del punto sin código: Driver pregunta si el pasajero va con él. */
export const CODIGO_CONFIRMAR_LEJOS = 'CONFIRMAR_LEJOS';
export const CONFIRMAR_LEJOS =
  'Estás a más de 1 km del punto de recogida. Si tu pasajero ya va contigo, confírmalo para iniciar el viaje.';
/** Sin código, el viaje no se salta «Llegué»: el pasajero recibe el aviso y empieza su espera. */
export const PRIMERO_LLEGUE = 'Primero marca «Llegué» cuando estés con tu pasajero.';

/** ¿Con esta preferencia, el viaje que se pide ahora lleva código? */
export function codigoPorPreferencia(
  modo: ModoCodigoViaje | string,
  ahora: Date,
  zonaHoraria: string,
): boolean {
  if (modo === 'siempre') return true;
  if (modo === 'noche') return esDeNoche(ahora, zonaHoraria);
  return false;
}

export async function modoCodigoViaje(db: D1Database, clienteId: string): Promise<ModoCodigoViaje> {
  const f = await db
    .prepare('SELECT modo FROM codigo_viaje_cliente WHERE usuario_id = ?')
    .bind(clienteId)
    .first<{ modo: ModoCodigoViaje }>();
  return f?.modo ?? 'apagado';
}

/**
 * ¿El viaje que este cliente pide ahora lleva código? Se decide al pedirlo: el pasajero y el
 * conductor ven lo mismo aunque cambie la hora en medio. Solo mira la preferencia del cliente.
 */
export async function pinParaViajeNuevo(
  db: D1Database,
  clienteId: string,
  zona: string,
  ahora = new Date(),
): Promise<boolean> {
  const modo = await modoCodigoViaje(db, clienteId);
  if (modo === 'apagado') return false;
  if (modo === 'siempre') return true;
  const z = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(zona)
    .first<{ zona_horaria: string }>();
  return codigoPorPreferencia(modo, ahora, z?.zona_horaria ?? 'America/New_York');
}

/**
 * Lo que la app del pasajero necesita para «No estoy en el vehículo», con el viaje en curso: si lo
 * puede avisar (no en un viaje para otra persona ni de un menor: quien pidió no va en el vehículo) y
 * si ya lo avisó. Una sola lectura.
 */
export async function noAbordoDelViaje(
  db: D1Database,
  id: string,
): Promise<{ puede: boolean; reportado: boolean }> {
  const f = await db
    .prepare(
      `SELECT v.pasajero_nombre IS NULL AND v.menor_nombre IS NULL AS puede,
              EXISTS (SELECT 1 FROM reportes_no_abordo r WHERE r.operacion_id = v.operacion_id) AS reportado
         FROM viajes v WHERE v.operacion_id = ?`,
    )
    .bind(id)
    .first<{ puede: number; reportado: number }>();
  return { puede: Number(f?.puede ?? 0) === 1, reportado: Number(f?.reportado ?? 0) === 1 };
}

viajeSinPin.get('/cuentas/codigo-viaje', async (c) => {
  const u = exigir(c);
  return c.json({ modo: await modoCodigoViaje(base(c), u.id) });
});

/** El cliente enciende o apaga su código (la app ya le mostró la advertencia antes de encenderlo). */
viajeSinPin.put('/cuentas/codigo-viaje', limiteIntentos(20, 60_000), async (c) => {
  const u = exigir(c);
  const d = await leerCuerpo(c, z.object({ modo: z.enum(MODOS_CODIGO_VIAJE) }));
  const db = base(c);
  if (d.modo === 'apagado')
    await db.prepare('DELETE FROM codigo_viaje_cliente WHERE usuario_id = ?').bind(u.id).run();
  else
    await db
      .prepare(
        `INSERT INTO codigo_viaje_cliente (usuario_id, modo) VALUES (?1, ?2)
         ON CONFLICT(usuario_id) DO UPDATE SET modo = ?2, cambiado_en = datetime('now')
           WHERE codigo_viaje_cliente.modo <> ?2`,
      )
      .bind(u.id, d.modo)
      .run();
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
      `SELECT o.cliente_id, o.conductor_id, o.tipo_operacion, v.estado FROM operaciones o
           JOIN viajes v ON v.operacion_id = o.id WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      tipo_operacion: string;
      estado: string;
    }>();
  if (!v || v.cliente_id !== u.id || v.tipo_operacion !== 'viaje_pasajero')
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (v.estado !== 'en_curso') throw new ErrorDatos('Tu viaje todavía no empezó.', undefined, 409);
  if (!(await noAbordoDelViaje(db, id)).puede)
    throw new ErrorDatos('Este viaje es para otra persona.', undefined, 409);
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
      detalle:
        'El pasajero avisó desde su app que el viaje empezó sin él («No estoy en el vehículo»). El dinero de Divoox de este viaje queda en revisión.',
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
