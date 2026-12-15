import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { guardarConfigFotoAlConectar, leerConfigFotoAlConectar } from '../fotoAlConectar';

/**
 * C-SIN-FOTO-AL-CONECTAR (15 dic 2026): la palanca de la foto de control al conectarse. Verificaciones →
 * Configuración. Apagada por defecto, general y por país. Cada cambio queda en la bitácora.
 */
export const fotoAlConectarRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

fotoAlConectarRutas.get('/admin/foto-al-conectar', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  const db = base(c);
  const [config, paises] = await Promise.all([
    leerConfigFotoAlConectar(db),
    db
      .prepare('SELECT DISTINCT pais FROM zonas WHERE activa = 1 ORDER BY pais LIMIT 100')
      .all<{ pais: string }>(),
  ]);
  return c.json({ config, paises: paises.results.map((p) => p.pais) });
});

fotoAlConectarRutas.put('/admin/foto-al-conectar', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean().optional(),
      paises: z.record(z.string().regex(/^[A-Za-z]{2}$/), z.boolean()).optional(),
    }),
  );
  const config = await guardarConfigFotoAlConectar(base(c), yo.id, d);
  return c.json({ config });
});
