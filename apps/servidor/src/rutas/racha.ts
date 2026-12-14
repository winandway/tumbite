import { Hono } from 'hono';
import { z } from 'zod';
import { LIMITES_RACHA, RACHA_FABRICA, escaleraRangos } from '@tumbite/compartido';
import type { Env } from '../env';
import { hitosConfig } from '../puntos';
import {
  configRacha,
  costoRachaMes,
  historialRacha,
  olvidarConfigRacha,
  rachaDeConductor,
  rankingRacha,
} from '../racha';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { exigirAgente } from './agentes';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026) — las rutas de la racha y de la barra de rangos.
 * Driver: su racha, su historial y la escalera de premios de rango. Superadmin: configuración por
 * ciudad (con historial), ranking y costo del mes. Gerente de Zona: ranking y costo de su ciudad.
 */
export const racha = new Hono<{ Bindings: Env; Variables: Variables }>();

racha.get('/repartidor/racha', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await rachaDeConductor(base(c), u.id));
});

racha.get('/repartidor/racha/historial', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await historialRacha(base(c), u.id));
});

/** C-BARRA-RANGOS: la escalera completa de rangos con el premio de la configuración del servidor. */
racha.get('/repartidor/rangos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const f = await db
    .prepare('SELECT puntos FROM repartidores WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ puntos: number }>();
  const puntos = Number(f?.puntos ?? 0);
  return c.json({ puntos, escalera: escaleraRangos(puntos, await hitosConfig(db)) });
});

// ───────── Superadmin ─────────

racha.get('/admin/racha', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results: zonas } = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 300')
    .all<{ id: string; nombre: string; pais: string }>();
  const ciudades = [];
  for (const z of zonas) ciudades.push({ ...z, config: await configRacha(db, z.id, z.pais) });
  const { results: historial } = await db
    .prepare(
      `SELECT h.zona_id, h.antes_json, h.despues_json, h.cambiado_en, u.nombre AS autor
         FROM racha_config_historial h LEFT JOIN usuarios u ON u.id = h.cambiado_por
        ORDER BY h.cambiado_en DESC LIMIT 30`,
    )
    .all();
  const hayTodas = await db.prepare("SELECT 1 FROM racha_config WHERE zona_id = '*'").first();
  return c.json({
    fabrica: RACHA_FABRICA,
    todas: hayTodas ? await configRacha(db, null, null) : null,
    ciudades,
    costo: await costoRachaMes(db, null),
    ranking: await rankingRacha(db, null, 50),
    historial,
  });
});

const entre = (l: { min: number; max: number }, error: string) =>
  z.number({ error }).int({ error }).min(l.min, { error }).max(l.max, { error });

const ESQUEMA_CONFIG = z.object({
  zonaId: z.string().trim().min(1).max(60),
  activa: z.boolean(),
  centavosHora: entre(LIMITES_RACHA.centavosHora, 'Los centavos por hora van de 0 a 100.'),
  rechazoMaxPct: entre(LIMITES_RACHA.rechazoMaxPct, 'El rechazo máximo va de 0 a 100 %.'),
  minutosGracia: entre(LIMITES_RACHA.minutosGracia, 'Los minutos para volver van de 5 a 240.'),
  minutosAviso: entre(LIMITES_RACHA.minutosAviso, 'El aviso va de 1 a 239 minutos.'),
  horasDia: entre(LIMITES_RACHA.horasDia, 'Las horas del día van de 1 a 16.'),
  multiplicadores: z
    .array(
      z.object({
        desde: z.number().int().min(1).max(365),
        milesimas: entre(LIMITES_RACHA.milesimas, 'El multiplicador va de ×1 a ×5.'),
      }),
    )
    .min(1)
    .max(10),
  bonos: z
    .array(
      z.object({
        dias: z.number().int().min(1).max(365),
        centavos: entre(LIMITES_RACHA.bonoCentavos, 'Cada bono va de 0 a 10.000 centavos.'),
      }),
    )
    .max(10),
  canjePct: entre(LIMITES_RACHA.canjePct, 'El descuento por viaje va de 0 a 50 % de la comisión.'),
  venceDias: entre(LIMITES_RACHA.venceDias, 'El vencimiento va de 1 a 365 días.'),
  topeMesPct: entre(LIMITES_RACHA.topeMesPct, 'El tope del mes va de 0 a 100 %.'),
});

racha.put('/admin/racha/config', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, ESQUEMA_CONFIG);
  if (d.minutosAviso >= d.minutosGracia)
    throw new ErrorDatos(
      'El aviso tiene que llegar antes de que pierda lo de hoy.',
      'minutosAviso',
    );
  const db = base(c);
  if (d.zonaId !== '*') {
    const z = await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(d.zonaId).first();
    if (!z) throw new ErrorDatos('Esa ciudad no existe.', 'zonaId', 404);
  }
  const antes = await db
    .prepare('SELECT * FROM racha_config WHERE zona_id = ?')
    .bind(d.zonaId)
    .first();
  const multiplicadores = [...d.multiplicadores].sort((a, b) => a.desde - b.desde);
  const bonos = [...d.bonos].sort((a, b) => a.dias - b.dias);
  const despues = { ...d, multiplicadores, bonos };
  await db.batch([
    db
      .prepare(
        `INSERT INTO racha_config (zona_id, activa, centavos_hora, rechazo_max_pct, minutos_gracia, minutos_aviso,
            horas_dia, multiplicadores_json, bonos_json, canje_pct, vence_dias, tope_mes_pct, cambiado_por, cambiado_en)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, datetime('now'))
         ON CONFLICT(zona_id) DO UPDATE SET activa = excluded.activa, centavos_hora = excluded.centavos_hora,
           rechazo_max_pct = excluded.rechazo_max_pct, minutos_gracia = excluded.minutos_gracia,
           minutos_aviso = excluded.minutos_aviso, horas_dia = excluded.horas_dia,
           multiplicadores_json = excluded.multiplicadores_json, bonos_json = excluded.bonos_json,
           canje_pct = excluded.canje_pct, vence_dias = excluded.vence_dias, tope_mes_pct = excluded.tope_mes_pct,
           cambiado_por = excluded.cambiado_por, cambiado_en = excluded.cambiado_en`,
      )
      .bind(
        d.zonaId,
        d.activa ? 1 : 0,
        d.centavosHora,
        d.rechazoMaxPct,
        d.minutosGracia,
        d.minutosAviso,
        d.horasDia,
        JSON.stringify(multiplicadores),
        JSON.stringify(bonos),
        d.canjePct,
        d.venceDias,
        d.topeMesPct,
        u.id,
      ),
    db
      .prepare(
        'INSERT INTO racha_config_historial (id, zona_id, antes_json, despues_json, cambiado_por) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        crypto.randomUUID(),
        d.zonaId,
        antes ? JSON.stringify(antes) : null,
        JSON.stringify(despues),
        u.id,
      ),
  ]);
  olvidarConfigRacha(db);
  return c.json({ ok: true, config: despues });
});

/** Quita la regla propia de una ciudad (o la de todas): vuelve a la de todas o a la de fábrica. */
racha.delete('/admin/racha/config/:zonaId', async (c) => {
  const u = exigir(c, 'admin');
  const zonaId = c.req.param('zonaId');
  const db = base(c);
  const antes = await db
    .prepare('SELECT * FROM racha_config WHERE zona_id = ?')
    .bind(zonaId)
    .first();
  if (!antes) return c.json({ ok: true });
  await db.batch([
    db.prepare('DELETE FROM racha_config WHERE zona_id = ?').bind(zonaId),
    db
      .prepare(
        'INSERT INTO racha_config_historial (id, zona_id, antes_json, despues_json, cambiado_por) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(crypto.randomUUID(), zonaId, JSON.stringify(antes), 'null', u.id),
  ]);
  olvidarConfigRacha(db);
  return c.json({ ok: true });
});

// ───────── Gerente de Zona (su panel web) ─────────

racha.get('/agent/streak', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const zonas = a.zona_id ? [a.zona_id] : [];
  const z = a.zona_id
    ? await db
        .prepare('SELECT pais FROM zonas WHERE id = ?')
        .bind(a.zona_id)
        .first<{ pais: string }>()
    : null;
  const cfg = await configRacha(db, a.zona_id ?? null, z?.pais ?? null);
  return c.json({
    activa: cfg.activa,
    costo: await costoRachaMes(db, zonas),
    ranking: await rankingRacha(db, zonas, 100),
  });
});
