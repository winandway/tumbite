import { Hono } from 'hono';
import { z } from 'zod';
import { HITOS_PUNTOS } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { PROGRAMA_PUNTOS, hitosConfig, olvidarHitos, pagosPuntosActivos } from '../puntos';

/**
 * C-PUNTOS-POR-COMISION (6 dic 2026): el equipo ve y ajusta los puntos y premios sin publicar de
 * nuevo (Rewards → «Puntos y premios»): el premio y la calidad de cada hito, el valor del punto por
 * ciudad, el tope mensual de premios por ciudad y el interruptor del pago (APAGADO hasta que Gerencia
 * confirme los montos). Cada cambio queda con su autor.
 */
export const puntosAdmin = new Hono<{ Bindings: Env; Variables: Variables }>();

const mesActual = () => new Date().toISOString().slice(0, 7);

puntosAdmin.get('/admin/puntos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const mes = mesActual();
  const [hitos, valores, topes, estados, pagos, conPuntos] = await Promise.all([
    hitosConfig(db),
    db
      .prepare(
        'SELECT zona_id AS zona, moneda, centavos_por_punto AS centavos FROM puntos_valor ORDER BY zona_id, moneda',
      )
      .all<{ zona: string; moneda: string; centavos: number }>(),
    db
      .prepare(
        `SELECT p.zona_id AS zona, p.mes, p.tope_centavos AS tope,
                COALESCE((SELECT SUM(r.monto_centavos) FROM rewards_reservas r
                           WHERE r.zona_id = p.zona_id AND r.mes = p.mes AND r.programa = p.programa), 0) AS usado
           FROM rewards_presupuesto p WHERE p.programa = ? AND p.mes >= ? ORDER BY p.mes, p.zona_id`,
      )
      .bind(PROGRAMA_PUNTOS, mes)
      .all<{ zona: string; mes: string; tope: number; usado: number }>(),
    db
      .prepare(
        'SELECT hito_unidades AS hito, estado, COUNT(*) AS n, SUM(monto_centavos) AS monto FROM rewards_hitos WHERE programa = ? GROUP BY 1, 2',
      )
      .bind(PROGRAMA_PUNTOS)
      .all<{ hito: number; estado: string; n: number; monto: number }>(),
    pagosPuntosActivos(db),
    db
      .prepare(
        'SELECT COUNT(*) AS conductores, COALESCE(SUM(puntos), 0) AS puntos FROM repartidores WHERE puntos > 0',
      )
      .first<{ conductores: number; puntos: number }>(),
  ]);
  return c.json({
    hitos,
    valores: valores.results,
    // «Con aviso antes de agotarse»: el panel marca el tope usado en 80 % o más.
    topes: topes.results.map((t) => ({
      ...t,
      casiAgotado: t.tope > 0 && t.usado / t.tope >= 0.8,
    })),
    estados: estados.results,
    pagosActivos: pagos,
    conductoresConPuntos: Number(conPuntos?.conductores ?? 0),
    puntosTotales: Number(conPuntos?.puntos ?? 0),
  });
});

puntosAdmin.put('/admin/puntos/premios', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      premios: z
        .array(
          z.object({
            hito: z
              .number()
              .int()
              .refine((h) => HITOS_PUNTOS.some((x) => x.puntos === h), {
                message: 'Ese hito no existe.',
              }),
            premioCentavos: z.number().int().min(0).max(10_000_000),
            nivelMinimo: z.enum(['inicial', 'plata', 'oro', 'diamante']),
          }),
        )
        .min(1)
        .max(HITOS_PUNTOS.length),
    }),
  );
  const db = base(c);
  await db.batch(
    d.premios.map((p) =>
      db
        .prepare(
          `INSERT INTO puntos_premios (hito_puntos, premio_centavos, nivel_minimo, autor_id) VALUES (?, ?, ?, ?)
           ON CONFLICT(hito_puntos) DO UPDATE SET premio_centavos = excluded.premio_centavos,
             nivel_minimo = excluded.nivel_minimo, autor_id = excluded.autor_id, actualizado_en = datetime('now')`,
        )
        .bind(p.hito, p.premioCentavos, p.nivelMinimo, yo.id),
    ),
  );
  olvidarHitos(db);
  console.warn('puntos: premios cambiados por', yo.id, JSON.stringify(d.premios));
  return c.json({ ok: true, hitos: await hitosConfig(db) });
});

puntosAdmin.put('/admin/puntos/valor', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      zona: z.string().trim().min(1).max(64),
      moneda: z
        .string()
        .trim()
        .regex(/^[A-Z]{3}$/, 'La moneda va en tres letras (USD, VES, COP, PEN).'),
      centavosPorPunto: z.number().int().min(1).max(100_000_000),
    }),
  );
  await base(c)
    .prepare(
      `INSERT INTO puntos_valor (zona_id, moneda, centavos_por_punto, autor_id) VALUES (?, ?, ?, ?)
       ON CONFLICT(zona_id, moneda) DO UPDATE SET centavos_por_punto = excluded.centavos_por_punto,
         autor_id = excluded.autor_id, actualizado_en = datetime('now')`,
    )
    .bind(d.zona, d.moneda, d.centavosPorPunto, yo.id)
    .run();
  console.warn('puntos: valor del punto cambiado por', yo.id, JSON.stringify(d));
  return c.json({ ok: true });
});

puntosAdmin.put('/admin/puntos/tope', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      zona: z.string().trim().min(2).max(64),
      mes: z.string().regex(/^\d{4}-\d{2}$/, 'El mes va como AAAA-MM.'),
      centavos: z.number().int().min(0).max(100_000_000),
    }),
  );
  await base(c)
    .prepare(
      `INSERT INTO rewards_presupuesto (zona_id, mes, programa, tope_centavos) VALUES (?, ?, ?, ?)
       ON CONFLICT(zona_id, mes, programa) DO UPDATE SET tope_centavos = excluded.tope_centavos`,
    )
    .bind(d.zona, d.mes, PROGRAMA_PUNTOS, d.centavos)
    .run();
  console.warn('puntos: tope mensual cambiado por', yo.id, JSON.stringify(d));
  return c.json({ ok: true });
});

/** El pago a la billetera: apagado hasta que Gerencia confirme los montos. */
puntosAdmin.put('/admin/puntos/pagos', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ activos: z.boolean() }));
  await base(c)
    .prepare(
      `INSERT INTO config (clave, valor) VALUES ('puntos_pagos', ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(d.activos ? 'activos' : 'apagados')
    .run();
  console.warn('puntos: pagos de premios', d.activos ? 'ENCENDIDOS' : 'apagados', 'por', yo.id);
  return c.json({ ok: true, pagosActivos: d.activos });
});
