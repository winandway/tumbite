import { Hono } from 'hono';
import { anotarFirmaTope, exigirFirmaTope, programaDeCupo } from '../topeRegalosZona';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { TIPOS_CUPO, type TipoCupo, guardarCupo, leerCupos, zonasConCupos } from '../cuposCampana';

/**
 * C-CUPOS-REGALO-ZONA (6 dic 2026): los cupos de regalo de campaña de cada zona, en el superadmin
 * (Saldo de conductores → Cupos de campaña). Mirar no escribe; cambiar deja su fila en la auditoría.
 */
export const cuposCampanaRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Los cupos de una zona (o de la primera con cupos), con lo dado y lo que queda. */
cuposCampanaRutas.get('/admin/campana-cupos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  c.header('cache-control', 'private, no-store');
  const zonas = await zonasConCupos(db);
  const pedida = (c.req.query('zona') ?? '').trim();
  const zona = pedida || zonas[0] || '';
  return c.json({ zonas, zona, cupos: zona ? await leerCupos(db, zona) : [] });
});

cuposCampanaRutas.put('/admin/campana-cupos/:zona/:tipo', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const zona = c.req.param('zona');
  const tipo = c.req.param('tipo') as TipoCupo;
  if (!TIPOS_CUPO.includes(tipo)) throw new ErrorDatos('Ese cupo no existe.', 'tipo', 404);
  const existe = await db.prepare('SELECT 1 AS si FROM zonas WHERE id = ?').bind(zona).first();
  if (!existe) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int().min(1),
      cupo: z.number().int().min(1).max(100_000),
      vigenciaDias: z.number().int().min(1).max(365).default(30),
      encendido: z.boolean(),
      // C-REGALOS-TOPE-ZONA: el motivo del dueño cuando el cambio pide su firma.
      motivo: z.string().trim().max(300).nullable().optional(),
    }),
  );
  // El tope por persona de un regalo de campaña: 20 USD.
  if (d.monto > 2000)
    throw new ErrorDatos(
      'Ese regalo pasa el máximo permitido de Divoox por persona.',
      'monto',
      400,
    );
  const { motivo, ...datos } = d;
  const firma = await exigirFirmaTope(c.env, db, u, {
    programa: programaDeCupo(tipo),
    zonaId: zona,
    motivo,
    despues: {
      activo: d.encendido,
      monto: d.monto,
      presupuesto: d.monto * d.cupo,
      diario: null,
      moneda: 'USD',
    },
  });
  const cupo = await guardarCupo(db, u.id, zona, tipo, datos);
  await anotarFirmaTope(db, u.id, firma);
  return c.json({ cupo });
});
