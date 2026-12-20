import { contacto } from './llamadaValencia';
import { Hono } from 'hono';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { type Variables, base, exigir } from '../sesion';
import { llamadaPosibleEntre, llamarConNumeroOculto, smsConfigurado, telefonoE164 } from '../sms';
import { ErrorDatos } from '../validar';

/**
 * C-MOVER-RECOGIDA, punto 5 (9 dic 2026): las llamadas entre pasajero y conductor de un viaje quedan
 * como evento del viaje, para poder auditar casos como el de la UNEG (el «estoy por el otro lado» fue
 * por teléfono, fuera de la app, y no quedó rastro). Como Uber y DiDi: «Llamar» dentro del viaje, con
 * el número oculto (Twilio llama primero a quien toca y, al contestar, marca al otro; los dos ven el
 * número de Divoox). Cada intento queda en `llamadas_viaje` y sale en la ficha del viaje.
 *
 * Solo donde la llamada oculta está encendida (PAISES_LLAMADA_OCULTA). En los demás países el botón no
 * aparece y se usa el chat del viaje, que ya queda guardado.
 */
export const llamadaViaje = new Hono<{ Bindings: Env; Variables: Variables }>();
llamadaViaje.route('/', contacto);

/** Países con llamada de número oculto (la voz de Twilio de Divoox está contratada para EE. UU.). */
export const PAISES_LLAMADA_OCULTA: ReadonlySet<string> = new Set(['US']);
const ESTADOS_LLAMADA = new Set(['asignado', 'conductor_llego', 'en_curso']);

/** ¿Se puede llamar con número oculto en este viaje? (las apps muestran o esconden «Llamar»). */
export function llamadaOcultaDisponible(env: Env, pais: string | null, estado: string) {
  return (
    smsConfigurado(env) && PAISES_LLAMADA_OCULTA.has(String(pais)) && ESTADOS_LLAMADA.has(estado)
  );
}

/** El pasajero o el conductor de un viaje activo llama al otro con el número oculto. */
llamadaViaje.post('/viajes/:id/llamar', async (c) => {
  const u = exigir(c, 'cliente', 'repartidor');
  const db = base(c);
  const id = c.req.param('id');
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, v.estado, z.pais,
              uc.telefono AS tel_cliente, ur.telefono AS tel_conductor
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN zonas z ON z.id = o.zona_id
         JOIN usuarios uc ON uc.id = o.cliente_id
         LEFT JOIN usuarios ur ON ur.id = o.conductor_id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      estado: string;
      pais: string | null;
      tel_cliente: string | null;
      tel_conductor: string | null;
    }>();
  if (!v || (u.id !== v.cliente_id && u.id !== v.conductor_id))
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  if (!llamadaOcultaDisponible(c.env, v.pais, v.estado) || !v.conductor_id)
    throw new ErrorDatos(
      'La llamada no está disponible en este viaje. Escríbele por el chat del viaje.',
      undefined,
      409,
    );
  const soyCliente = u.id === v.cliente_id;
  const yo = telefonoE164(soyCliente ? v.tel_cliente : v.tel_conductor);
  const otro = telefonoE164(soyCliente ? v.tel_conductor : v.tel_cliente);
  if (!yo)
    throw new ErrorDatos(
      'Agrega tu número de celular en tu cuenta para poder llamar.',
      undefined,
      409,
    );
  if (!otro)
    throw new ErrorDatos(
      'La otra persona no tiene celular registrado. Escríbele por el chat del viaje.',
      undefined,
      409,
    );
  // C-LLAMADA-SOLO-DONDE-HAY-VOZ: un celular fuera de los destinos de la voz de Divoox va al chat.
  if (!llamadaPosibleEntre(c.env, yo, otro))
    throw new ErrorDatos(
      'La llamada no está disponible en este viaje. Escríbele por el chat del viaje.',
      undefined,
      409,
    );
  const fila = (estado: 'llamando' | 'error') =>
    db
      .prepare(
        'INSERT INTO llamadas_viaje (id, operacion_id, de_usuario, de_rol, estado, estado_viaje) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(nuevoId(), id, u.id, soyCliente ? 'cliente' : 'conductor', estado, v.estado)
      .run();
  try {
    await llamarConNumeroOculto(c.env, yo, otro);
  } catch (e) {
    console.error('llamada del viaje', id, e);
    await fila('error');
    throw new ErrorDatos(
      'No pudimos conectar la llamada. Intenta otra vez o escribe por el chat.',
      undefined,
      503,
    );
  }
  await fila('llamando');
  return c.json({ ok: true, estado: 'llamando' });
});
