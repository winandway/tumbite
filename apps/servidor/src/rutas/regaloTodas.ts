import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  cuentasSinRegalo,
  entregarRegaloTodas,
  guardarRegaloTodas,
  leerRegaloTodas,
  marcarTarjetaRegaloVista,
  regaloDeCuenta,
} from '../regaloTodas';
import { entregarCampana } from '../cuposCampana';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { promoTerminadaDeCuenta } from '../promoVenceZona';

/** C-REGALO-TODAS (1 dic 2026): la tarjeta regalo de la cuenta y el interruptor del equipo. */
export const regaloTodas = new Hono<{ Bindings: Env; Variables: Variables }>();

/** La tarjeta regalo (Inicio y Cuenta de las dos apps). Con la regla encendida, la entrega si falta. */
regaloTodas.get('/cuentas/yo/regalo', async (c) => {
  const u = exigir(c);
  c.header('cache-control', 'private, no-store');
  // C-CUPOS-REGALO-ZONA: el de campaña de su zona, si le toca (el general va primero, adentro).
  await entregarCampana(c.env, base(c), u.id);
  const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
  const regalo = await regaloDeCuenta(c.env, base(c), u.id, idioma);
  // C-PROMO-TERMINADA: sin tarjeta, el mensaje amable de que la promoción de su zona terminó.
  const terminada = regalo ? null : await promoTerminadaDeCuenta(base(c), u.id, idioma);
  return c.json({ regalo, terminada });
});

/**
 * C-REGALO-COMERCIO-TARJETA-UNA-VEZ: el inicio del comercio la llama apenas pinta la tarjeta grande.
 * Desde ahí el regalo es solo una línea en su saldo. No mueve dinero.
 */
regaloTodas.post('/cuentas/yo/regalo/vista', async (c) => {
  const u = exigir(c);
  await marcarTarjetaRegaloVista(base(c), u.id);
  return c.json({ ok: true });
});

regaloTodas.get('/admin/regalo-todas', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  return c.json({ config: await leerRegaloTodas(db), faltan: (await cuentasSinRegalo(db)).length });
});

/** Encender o apagar, con el monto y el presupuesto (queda en la auditoría con el nombre). */
regaloTodas.put('/admin/regalo-todas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      monto: z.number().int().min(1).max(1000).default(500),
      presupuesto: z.number().int().min(0).max(1_000_000),
    }),
  );
  await guardarRegaloTodas(base(c), u.id, d);
  return c.json({ config: await leerRegaloTodas(base(c)) });
});

/**
 * Entregar de una vez a todas las cuentas reales que faltan. Exige escribir el total que se va a
 * entregar (como la carga masiva): si no coincide con lo que falta, no se mueve nada.
 */
regaloTodas.post('/admin/regalo-todas/entregar', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ cuentas: z.number().int().min(1).max(500) }));
  const db = base(c);
  const cfg = await leerRegaloTodas(db);
  if (!cfg.activo)
    throw new ErrorDatos('El regalo para todas las cuentas está apagado.', undefined, 409);
  const ids = await cuentasSinRegalo(db);
  if (ids.length !== d.cuentas)
    throw new ErrorDatos(
      `Faltan ${ids.length} cuentas, no ${d.cuentas}. Revisa el número y vuelve a intentar.`,
      'cuentas',
      409,
    );
  let cuentas = 0;
  let total = 0;
  for (const id of ids) {
    const m = await entregarRegaloTodas(c.env, db, id);
    if (m > 0) {
      cuentas++;
      total += m;
    }
  }
  await db
    .prepare(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
       VALUES (?, 'regalo_todas_entregar', 'regalo-todas', ?, ?)`,
    )
    .bind(u.id, JSON.stringify({ faltaban: ids.length }), JSON.stringify({ cuentas, total }))
    .run();
  return c.json({ faltaban: ids.length, cuentas, total, sinEntregar: ids.length - cuentas });
});
