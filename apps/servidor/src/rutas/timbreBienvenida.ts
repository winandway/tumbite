import { Hono } from 'hono';
import type { Env } from '../env';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { type Variables, base, exigir } from '../sesion';
import {
  type MotivoNo,
  estadoTimbreBienvenida,
  iniciarTimbreBienvenida,
  lanzarTimbreBienvenida,
} from '../timbreBienvenida';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia) — todos los países. La prueba de timbre de
 * UN conductor, pedida por él mismo desde Driver (la lógica vive en `timbreBienvenida.ts`):
 *
 * - `GET  /conductor/timbre-bienvenida`: ¿se puede hacer ahora?, ¿ya confirmó alguna vez?, ¿cómo va el
 *   último intento? Solo lectura (mirar no escribe).
 * - `POST /conductor/timbre-bienvenida/iniciar`: anota el intento y arranca la cuenta regresiva (20 s).
 * - `POST /conductor/timbre-bienvenida/:id/lanzar`: a los cero segundos, manda el aviso y abre la
 *   oferta de prueba (la misma pantalla de oferta de siempre; «Aceptar» = «Me llegó»).
 */
export const timbreBienvenidaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

const TEXTO: Record<MotivoNo | 'todavia' | 'vencida' | 'no_existe', { es: string; en: string }> = {
  no_conductor: {
    es: 'Esta prueba es solo para conductores.',
    en: 'This test is only for drivers.',
  },
  cuenta_sin_aprobar: {
    es: 'La prueba se hace cuando tu cuenta ya está aprobada.',
    en: 'The test is done once your account is approved.',
  },
  desconectado: {
    es: 'Conéctate para hacer la prueba: solo sale estando conectado.',
    en: 'Go online to do the test: it only goes out while you are online.',
  },
  ocupado: {
    es: 'Ahora tienes un viaje u oferta abierta. Haz la prueba cuando termines.',
    en: 'You have a ride or an open offer right now. Do the test when you finish.',
  },
  sin_servicio: {
    es: 'Activa Moto o Carro para hacer la prueba.',
    en: 'Turn on Moto or Car to do the test.',
  },
  sin_zona: {
    es: 'Todavía no tienes una ciudad asignada. Abre la app en tu ciudad y vuelve a intentar.',
    en: 'You do not have a city yet. Open the app in your city and try again.',
  },
  muchos_intentos: {
    es: 'Ya hiciste varias pruebas hoy. Escríbenos a soporte si algo no suena.',
    en: 'You already did several tests today. Write to support if something does not ring.',
  },
  muy_pronto: {
    es: 'Espera unos segundos antes de probar otra vez.',
    en: 'Wait a few seconds before trying again.',
  },
  todavia: {
    es: 'Todavía no: falta la cuenta regresiva.',
    en: 'Not yet: the countdown is not over.',
  },
  vencida: {
    es: 'La cuenta regresiva venció. Empieza otra prueba.',
    en: 'The countdown expired. Start another test.',
  },
  no_existe: { es: 'No encontramos esa prueba.', en: 'We could not find that test.' },
};

const textoDe = (
  c: { req: { header: (n: string) => string | undefined } },
  k: keyof typeof TEXTO,
) =>
  // eslint-disable-next-line security/detect-object-injection -- `k` es una clave fija del propio archivo
  TEXTO[k][idiomaDeLaPeticion((n) => c.req.header(n)) === 'en' ? 'en' : 'es'];

timbreBienvenidaRutas.get('/conductor/timbre-bienvenida', async (c) => {
  const u = exigir(c, 'repartidor');
  c.header('Cache-Control', 'private, no-store');
  return c.json(await estadoTimbreBienvenida(base(c), u.id));
});

timbreBienvenidaRutas.post('/conductor/timbre-bienvenida/iniciar', async (c) => {
  const u = exigir(c, 'repartidor');
  const r = await iniciarTimbreBienvenida(base(c), u.id);
  if (!r.ok) return c.json({ error: textoDe(c, r.motivo), motivo: r.motivo }, 409);
  return c.json({ id: r.id, segundos: r.segundos, servicio: r.servicio });
});

timbreBienvenidaRutas.post('/conductor/timbre-bienvenida/:id/lanzar', async (c) => {
  const u = exigir(c, 'repartidor');
  const r = await lanzarTimbreBienvenida(c.env, base(c), u.id, c.req.param('id').slice(0, 80));
  if (r.ok) return c.json({ id: r.id, segundos: r.segundos, yaEnviada: r.yaEnviada });
  const estado = r.error === 'no_existe' ? 404 : r.error === 'vencida' ? 410 : 409;
  return c.json(
    { error: textoDe(c, r.error), motivo: r.error, ...(r.faltan ? { faltan: r.faltan } : {}) },
    estado,
  );
});
