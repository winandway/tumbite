import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  type ResultadoEnlace,
  contarSinVerificar,
  empezarTanda,
  esquemaAjustesVerificar,
  guardarAjustesVerificar,
  leerAjustesVerificar,
  mandarEnlaceVerificar,
  pararTanda,
  registroTanda,
  tandaActual,
} from '../verificarCelularEnlace';

/**
 * C-CODIGO-LLEGA (6 dic 2026): el panel del equipo para que la gente confirme su celular.
 * - `POST /admin/usuarios/:id/telefono/enlace`: «Mandarle el enlace para verificar» (ficha y ticket).
 * - `GET /admin/verificar-celular`: cuántos sin verificar hay por rol, los ajustes y la tanda actual.
 * - `PUT /admin/verificar-celular/ajustes`: el interruptor (apagado de fábrica) y los topes.
 * - `POST /admin/verificar-celular/tanda` y `/tanda/:id/parar`: «Enviar a todos los sin verificar».
 * Lo de cada envío y de la tanda está en `verificarCelularEnlace.ts`.
 */
export const verificarCelularAdmin = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Lo que pasó, dicho al equipo. */
const MOTIVOS: Record<Exclude<ResultadoEnlace, 'enviado'>, [409 | 422 | 429 | 503, string]> = {
  sin_meta: [503, 'WhatsApp de Meta no está conectado en este sitio.'],
  plantilla_no_aprobada: [
    409,
    'La plantilla «divoox_verificar_celular» todavía no está aprobada en Meta.',
  ],
  ya_verificado: [409, 'Esa cuenta ya tiene su celular confirmado.'],
  sin_celular: [422, 'Esa cuenta no tiene celular: la persona tiene que escribirlo en la app.'],
  no_aplica: [
    409,
    'A esa cuenta no se le manda (es interna o de prueba, pidió la baja o no es de cliente, conductor ni comercio).',
  ],
  repetido: [429, 'A esa cuenta ya se le mandó el enlace en las últimas 24 horas.'],
  // C-PRUEBAS-SOLO-AUTORIZADOS: solo pasa en el sitio de pruebas (texto de siempre: el panel lo traduce).
  omitido: [503, 'Meta no aceptó el mensaje. Inténtalo más tarde.'],
  fallido: [503, 'Meta no aceptó el mensaje. Inténtalo más tarde.'],
};

verificarCelularAdmin.post('/admin/usuarios/:id/telefono/enlace', async (c) => {
  const admin = exigir(c, 'admin');
  const r = await mandarEnlaceVerificar(c.env, base(c), c.req.param('id'), {
    origen: 'manual',
    actorId: admin.id,
  });
  if (r !== 'enviado') {
    const [estado, mensaje] = new Map(Object.entries(MOTIVOS)).get(r) ?? MOTIVOS.fallido;
    throw new ErrorDatos(mensaje, undefined, estado);
  }
  return c.json({ ok: true, resultado: r });
});

verificarCelularAdmin.get('/admin/verificar-celular', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const rolQ = c.req.query('rol');
  const rol = rolQ === 'repartidor' || rolQ === 'cliente' ? rolQ : undefined;
  const tanda = await tandaActual(db, rol);
  return c.json({
    sinVerificar: await contarSinVerificar(db),
    ajustes: await leerAjustesVerificar(db),
    tanda,
    registro: tanda ? await registroTanda(db, tanda.id) : [],
  });
});

verificarCelularAdmin.put('/admin/verificar-celular/ajustes', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaAjustesVerificar);
  await guardarAjustesVerificar(base(c), d);
  return c.json({ ajustes: d });
});

verificarCelularAdmin.post('/admin/verificar-celular/tanda', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ rol: z.enum(['cliente', 'repartidor']), confirmar: z.boolean() }),
  );
  const tanda = await empezarTanda(base(c), d.rol, admin.id, d.confirmar);
  return c.json({ tanda }, 201);
});

verificarCelularAdmin.post('/admin/verificar-celular/tanda/:id/parar', async (c) => {
  exigir(c, 'admin');
  await pararTanda(base(c), c.req.param('id'));
  return c.json({ tanda: await tandaActual(base(c)) });
});
