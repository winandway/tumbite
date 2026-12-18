import { Hono } from 'hono';
import { z } from 'zod';
import { LISTA_CELDAS, baseDeCelda, tieneCelda } from '../celdas';
import type { Env } from '../env';
import { leerAvance, pasoDeMudanza } from '../mudanza';
import { NO_SE_RESPALDAN } from '../copiaBase';
import type { Variables } from '../sesion';
import { ErrorDatos } from '../validar';

/**
 * C-BASE-POR-PAIS fase 3 (15 dic 2026) — Venezuela. La mudanza de un estado, un paso corto por
 * llamada (una invocación admite mil consultas a la base). La conduce `scripts/celdas/mudar-estado.mjs`
 * desde la Mac con `MUDANZA_SECRETO`; sin ese secreto en el sitio, la ruta no existe.
 */
export const mudanza = new Hono<{ Bindings: Env; Variables: Variables }>();

async function igualesSeguro(a: string, b: string): Promise<boolean> {
  const h = async (x: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [ha, hb] = await Promise.all([h(a), h(b)]);
  return ha.every((v, i) => v === hb.at(i));
}

/**
 * El volcado de una base entera a una carpeta propia (`<prefijo>/<tabla>.json`), antes de mudar. No usa
 * la copia diaria (C-COPIA-A-SU-HORA): esa lleva su turno y su «última copia» en la base, y un volcado
 * de la mudanza no puede hacerle creer que el día ya tiene su copia. Las sesiones no se vuelcan.
 */
export async function volcarBase(db: D1Database, almacen: R2Bucket, prefijo: string) {
  const { results: tablas } = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
    )
    .all<{ name: string }>();
  let filas = 0;
  let n = 0;
  for (const { name } of tablas) {
    if (NO_SE_RESPALDAN.has(name) || !/^[a-z_0-9]+$/.test(name)) continue;
    const { results } = await db.prepare(`SELECT * FROM "${name}"`).all<Record<string, unknown>>();
    await almacen.put(`${prefijo}/${name}.json`, JSON.stringify(results), {
      httpMetadata: { contentType: 'application/json' },
    });
    filas += results.length;
    n++;
  }
  return { tablas: n, filas };
}

const pedido = z.object({
  celda: z.string().refine(tieneCelda, 'Celda desconocida.'),
  sentido: z.enum(['ida', 'vuelta']),
  paso: z.enum([
    'respaldo',
    'estado',
    'plan',
    'copiar',
    'verificar',
    'directorio',
    'sesiones',
    'quitar',
  ]),
});

mudanza.post('/interno/mudanza', async (c) => {
  const secreto = c.env.MUDANZA_SECRETO;
  const dado = c.req.header('x-mudanza-secreto') ?? '';
  if (!secreto || dado.length !== secreto.length || !(await igualesSeguro(dado, secreto)))
    throw new ErrorDatos('No encontrado.', undefined, 404);
  const d = pedido.parse(await c.req.json());
  const celda = LISTA_CELDAS.find((x) => x === d.celda)!;
  const almacen = c.env.BUCKET;
  const base = baseDeCelda(c.env, celda);
  const central = c.env.DB;
  if (!almacen || !base || !central)
    throw new ErrorDatos(
      `La base de ${celda} o el almacén no están conectados a este sitio.`,
      undefined,
      503,
    );
  if (d.paso === 'estado') return c.json({ avance: await leerAvance(almacen, celda, d.sentido) });
  if (d.paso === 'respaldo') {
    // Respaldo completo de las DOS bases antes de tocar nada, con su propio nombre (no pisa el diario).
    const hora = new Date().toISOString().slice(0, 16).replace(':', '');
    const deCentral = await volcarBase(
      central,
      almacen,
      `respaldos-mudanza/${celda}-${hora}/central`,
    );
    const deCelda = await volcarBase(base, almacen, `respaldos-mudanza/${celda}-${hora}/celda`);
    return c.json({
      respaldo: `respaldos-mudanza/${celda}-${hora}`,
      central: deCentral,
      celda: deCelda,
    });
  }
  const avance = await pasoDeMudanza({ central, celda: base }, almacen, celda, d.sentido, d.paso);
  // El plan entero no viaja de vuelta (pesa): solo sus cuentas y lo que no tuvo dueño.
  const { plan, ...resto } = avance;
  return c.json({
    avance: resto,
    plan: plan && {
      cuentas: plan.cuentas,
      sinDueno: plan.sinDueno,
      reflejos: Object.fromEntries(Object.entries(plan.reflejos).map(([n, l]) => [n, l.length])),
      quedanComoReflejo: Object.fromEntries(
        Object.entries(plan.quedanComoReflejo).map(([n, l]) => [n, l.length]),
      ),
    },
  });
});
