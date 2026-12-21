import { Hono } from 'hono';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';
import { pinNuevo } from '../viajeCrear';
import { ponerEnPunto } from './pinMataMapa';

/**
 * C-PIN-CON-SALIDA (20 dic 2026, orden de Richard; todos los países, Moto, Carro y todo viaje de
 * pasajeros). Caso real: un conductor de El Vigía llegó por su pasajero, escribió el
 * código cinco veces, ninguna coincidió y la app lo dejó con «Demasiados intentos. Llama a soporte»
 * para siempre. Soltó la carrera con el pasajero al lado. En producción, de cada siete viajes con un
 * código errado, cinco terminaban cancelados o en «no se presentó»: un error no tenía regreso, y el
 * sistema ni siquiera guardaba qué se había escrito, así que nadie podía saber por qué falló.
 *
 * Regla: un código que no coincide NUNCA deja al conductor sin salida.
 *  1. Cada error queda anotado en `intentos_codigo_viaje` con lo que se escribió y a qué se parece
 *     (un dígito de diferencia, dígitos cruzados, el código de otro viaje del mismo pasajero…).
 *  2. En cada error el pasajero recibe un aviso con SU código, para que lo lea de la pantalla.
 *  3. Al quinto error el código se renueva (el pasajero lo ve en su app y le llega en un aviso) y los
 *     intentos vuelven a empezar. Hasta dos renovaciones: quince intentos en total.
 *  4. El pasajero puede tocar «Ya estoy con mi conductor» en su app: es la prueba más fuerte de que
 *     van juntos, y el viaje empieza sin código (aunque los intentos estén agotados).
 * El freno contra adivinar el código sigue: cinco intentos por código, y cada código nuevo solo lo ve
 * el pasajero. Un viaje para otra persona o de un menor no renueva el código (se entregó por fuera de
 * la app): ahí la salida es la confirmación de quien lo pidió.
 */
export const pinConSalida = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Equivocaciones por código (las mismas de siempre). */
export const INTENTOS_POR_CODIGO = 5;
/** Veces que el código se renueva solo antes de exigir la confirmación del pasajero. */
export const RENOVACIONES_CODIGO_MAXIMAS = 2;

export const CODIGO_CODIGO_RENOVADO = 'CODIGO_RENOVADO';
export const CODIGO_PIDE_CONFIRMACION = 'PIDE_CONFIRMACION_PASAJERO';

export const CODIGO_NO_COINCIDE =
  'El código no coincide. Tu pasajero lo tiene en su app, en la pantalla del viaje: pídele que te lo lea de ahí. Le acabamos de mandar un aviso con su código.';
export const CODIGO_RENOVADO =
  'El código no coincidió cinco veces, así que le mandamos un código NUEVO a tu pasajero. Pídele que lo lea en su app, en la pantalla del viaje, y escríbelo.';
export const PIDE_CONFIRMACION =
  'El código no coincide. Pídele a tu pasajero que abra el viaje en su app y toque «Ya estoy con mi conductor»: con eso empiezas sin código.';

type ViajeConCodigo = {
  id: string;
  pin_recogida: string;
  intentos_pin: number;
  /** Viaje para otra persona o de un menor: su código se entregó por fuera de la app. */
  codigoFijo: boolean;
};

/** A qué se parece lo que escribió el conductor (para saber por qué falló un código). */
export function parecidoDelCodigo(
  escrito: string,
  vigente: string,
  anteriores: readonly string[],
  otrosViajes: readonly string[],
): string {
  if (anteriores.includes(escrito)) return 'codigo_anterior';
  if (otrosViajes.includes(escrito)) return 'otro_viaje_del_pasajero';
  const iguales = [...escrito].filter((d, i) => d === vigente.charAt(i)).length;
  if (iguales === 3) return 'un_digito';
  if ([...escrito].sort().join('') === [...vigente].sort().join('')) return 'digitos_cruzados';
  return 'otro';
}

/** ¿El pasajero ya confirmó desde su app que está con su conductor? */
export async function abordajeConfirmado(
  db: D1Database,
  id: string,
  conductorId: string,
): Promise<boolean> {
  // La confirmación es para ESE conductor: si el viaje pasa a otro, hay que confirmar de nuevo.
  const f = await db
    .prepare(
      'SELECT 1 AS si FROM abordajes_confirmados WHERE operacion_id = ? AND conductor_id = ?',
    )
    .bind(id, conductorId)
    .first<{ si: number }>();
  return Boolean(f);
}

/** Lo que la app del pasajero necesita para ofrecer «Ya estoy con mi conductor». */
export async function codigoParaPasajero(db: D1Database, id: string, estado: string) {
  if (!['asignado', 'conductor_llego'].includes(estado))
    return { codigoNoCoincide: 0, abordajeConfirmado: false };
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM intentos_codigo_viaje i WHERE i.operacion_id = o.id
                 AND i.conductor_id = o.conductor_id) AS fallos,
              EXISTS (SELECT 1 FROM abordajes_confirmados a WHERE a.operacion_id = o.id
                 AND a.conductor_id = o.conductor_id) AS confirmado
         FROM operaciones o WHERE o.id = ?`,
    )
    .bind(id)
    .first<{ fallos: number; confirmado: number }>();
  return {
    codigoNoCoincide: Number(f?.fallos ?? 0),
    abordajeConfirmado: Number(f?.confirmado ?? 0) === 1,
  };
}

const avisarPasajero = (
  env: Env,
  db: D1Database,
  id: string,
  texto: (i: 'es' | 'en') => { titulo: string; cuerpo: string },
) =>
  db
    .prepare('SELECT cliente_id FROM operaciones WHERE id = ?')
    .bind(id)
    .first<{ cliente_id: string }>()
    .then((o) =>
      o
        ? notificar(env, db, { id: o.cliente_id, app: 'cliente' }, (i) => ({
            ...texto(i),
            datos: { tipo: 'viaje', viajeId: id },
          }))
        : undefined,
    )
    .catch((e: unknown) => console.error('pin-con-salida: aviso al pasajero', id, e));

/** Los intentos agotados sin renovación posible: solo vale la confirmación del pasajero. */
export async function exigirConfirmacionDelPasajero(env: Env, db: D1Database, id: string) {
  await avisarPasajero(env, db, id, (i) =>
    i === 'en'
      ? {
          titulo: 'Your driver needs you to confirm',
          cuerpo: 'Open your trip and tap “I’m with my driver” so the trip can start.',
        }
      : {
          titulo: 'Tu conductor necesita que confirmes',
          cuerpo: 'Abre tu viaje y toca «Ya estoy con mi conductor» para que el viaje empiece.',
        },
  );
  return new ErrorDatos(PIDE_CONFIRMACION, 'pin', 429, CODIGO_PIDE_CONFIRMACION);
}

/**
 * El conductor escribió un código que no coincide. Anota el error, avisa al pasajero y devuelve el
 * error que hay que lanzar (siempre con una salida: releerlo, el código nuevo o la confirmación).
 */
export async function codigoQueNoCoincide(
  env: Env,
  db: D1Database,
  v: ViajeConCodigo,
  conductorId: string,
  escrito: string,
): Promise<ErrorDatos> {
  const [previos, otros] = await Promise.all([
    db
      .prepare(
        'SELECT codigo_vigente FROM intentos_codigo_viaje WHERE operacion_id = ? ORDER BY id',
      )
      .bind(v.id)
      .all<{ codigo_vigente: string }>(),
    db
      .prepare(
        `SELECT x.pin_recogida FROM viajes x JOIN operaciones o ON o.id = x.operacion_id
          WHERE o.cliente_id = (SELECT cliente_id FROM operaciones WHERE id = ?1)
            AND o.id <> ?1 ORDER BY o.creado_en DESC LIMIT 5`,
      )
      .bind(v.id)
      .all<{ pin_recogida: string }>(),
  ]);
  const anteriores = previos.results
    .map((p) => p.codigo_vigente)
    .filter((p) => p !== v.pin_recogida);
  await db
    .prepare(
      `INSERT INTO intentos_codigo_viaje (operacion_id, conductor_id, escrito, codigo_vigente, parecido)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      v.id,
      conductorId,
      escrito,
      v.pin_recogida,
      parecidoDelCodigo(
        escrito,
        v.pin_recogida,
        anteriores,
        otros.results.map((o) => o.pin_recogida),
      ),
    )
    .run();
  const total = previos.results.length + 1;
  const agotado = v.intentos_pin + 1 >= INTENTOS_POR_CODIGO;
  if (!agotado) {
    await db
      .prepare('UPDATE viajes SET intentos_pin = intentos_pin + 1 WHERE operacion_id = ?')
      .bind(v.id)
      .run();
    await avisarPasajero(env, db, v.id, (i) =>
      i === 'en'
        ? {
            titulo: `Your trip code is ${v.pin_recogida}`,
            cuerpo:
              'Your driver typed a code that doesn’t match. Read it to them from your trip screen.',
          }
        : {
            titulo: `El código de tu viaje es ${v.pin_recogida}`,
            cuerpo:
              'Tu conductor escribió un código que no coincide. Léeselo desde la pantalla de tu viaje.',
          },
    );
    return new ErrorDatos(CODIGO_NO_COINCIDE, 'pin', 409);
  }
  const puedeRenovar =
    !v.codigoFijo && total < INTENTOS_POR_CODIGO * (RENOVACIONES_CODIGO_MAXIMAS + 1);
  if (!puedeRenovar) {
    await db
      .prepare('UPDATE viajes SET intentos_pin = intentos_pin + 1 WHERE operacion_id = ?')
      .bind(v.id)
      .run();
    return exigirConfirmacionDelPasajero(env, db, v.id);
  }
  let nuevo = pinNuevo();
  while (nuevo === v.pin_recogida || anteriores.includes(nuevo)) nuevo = pinNuevo();
  await db
    .prepare(
      `UPDATE viajes SET pin_recogida = ?, intentos_pin = 0
        WHERE operacion_id = ? AND estado IN ('asignado', 'conductor_llego')`,
    )
    .bind(nuevo, v.id)
    .run();
  await avisarPasajero(env, db, v.id, (i) =>
    i === 'en'
      ? {
          titulo: `Your NEW trip code is ${nuevo}`,
          cuerpo:
            'The code didn’t match five times, so we changed it. Read the new one to your driver.',
        }
      : {
          titulo: `El código NUEVO de tu viaje es ${nuevo}`,
          cuerpo:
            'El código no coincidió cinco veces y lo cambiamos. Léele el nuevo a tu conductor.',
        },
  );
  return new ErrorDatos(CODIGO_RENOVADO, 'pin', 409, CODIGO_CODIGO_RENOVADO);
}

/**
 * «Ya estoy con mi conductor»: el pasajero confirma desde su app que van juntos. Con eso el viaje
 * empieza sin código. Solo el dueño del viaje, con conductor asignado y antes de empezar.
 */
pinConSalida.post('/viajes/:id/abordaje', limiteIntentos(10, 60_000), async (c) => {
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
  if (!v.conductor_id || !['asignado', 'conductor_llego'].includes(v.estado))
    throw new ErrorDatos(
      v.estado === 'en_curso' ? 'Tu viaje ya empezó.' : 'Tu conductor todavía no está en camino.',
      undefined,
      409,
    );
  const r = await db
    .prepare(
      `INSERT INTO abordajes_confirmados (operacion_id, cliente_id, conductor_id)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(operacion_id) DO UPDATE SET conductor_id = ?3, confirmado_en = datetime('now')
         WHERE abordajes_confirmados.conductor_id <> ?3`,
    )
    .bind(id, u.id, v.conductor_id)
    .run();
  // C-LLEGUE-LEJOS-HONESTO: si «Llegué» fue lejos, la confirmación también prueba que ya se ven.
  if (v.estado === 'conductor_llego') await ponerEnPunto(db, id);
  if ((r.meta?.changes ?? 0) > 0)
    await notificar(c.env, db, { id: v.conductor_id, app: 'repartidor' }, (i) =>
      i === 'en'
        ? {
            titulo: 'Your passenger confirmed they’re with you',
            cuerpo: 'Slide to start the trip. You don’t need the code.',
            datos: { tipo: 'viaje', viajeId: id },
          }
        : {
            titulo: 'Tu pasajero confirmó que está contigo',
            cuerpo: 'Desliza para iniciar el viaje. Ya no hace falta el código.',
            datos: { tipo: 'viaje', viajeId: id },
          },
    ).catch((e: unknown) => console.error('pin-con-salida: aviso al conductor', id, e));
  return c.json({ ok: true });
});
