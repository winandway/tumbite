import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { accesoDe } from '../accesoInterno';
import {
  CLAVE_COBRO_DESDE,
  CLAVE_COBRO_SEMANAL,
  cobroDesde,
  cobroSemanalEncendido,
} from '../flotaRegimen';
import {
  TOPE_LOTE_FLOTA,
  agregarAFlota,
  agregarLoteAFlota,
  buscarParaFlota,
  crearSocioFlota,
  historialFlota,
  listarSocios,
  miFlota,
  sacarDeFlota,
  unirCuentaSocio,
} from '../socioFlota';
import { ErrorDatos, leerCuerpo } from '../validar';
import { sitioPublico } from './programaReferidos';

/**
 * C-SOCIO-FLOTA (16 dic 2026): el superadmin crea al Socio de Flota (persona y ciudad) con su código,
 * su enlace y su QR, y une su cuenta de Divoox. El socio ve «Mi flota» (solo lo suyo). Mirar no escribe.
 */
export const socioFlota = new Hono<{ Bindings: Env; Variables: Variables }>();

socioFlota.get('/admin/socios-flota', async (c) => {
  exigir(c, 'admin');
  return c.json({ socios: await listarSocios(base(c), sitioPublico(c)) });
});

socioFlota.post('/admin/socios-flota', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(3).max(80),
      zonaId: z.string().min(1).max(64),
    }),
  );
  const db = base(c);
  const r = await crearSocioFlota(db, { ...d, autorId: u.id });
  const socio = (await listarSocios(db, sitioPublico(c))).find((s) => s.id === r.id);
  return c.json({ socio }, 201);
});

socioFlota.put('/admin/socios-flota/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ cuenta: z.string().trim().min(5).max(120) }));
  const r = await unirCuentaSocio(base(c), {
    id: c.req.param('id'),
    cuenta: d.cuenta,
    autorId: u.id,
  });
  return c.json({ ok: true, cuenta: r.nombre });
});

/** «Mi flota» del Socio de Flota: solo los conductores que vinieron de su código. */
socioFlota.get('/socio-flota/mi-flota', async (c) => {
  const u = exigir(c);
  const vista = await miFlota(base(c), u.id, sitioPublico(c));
  if (!vista) throw new ErrorDatos('Esta cuenta no tiene una flota.', undefined, 404);
  c.header('cache-control', 'no-store');
  return c.json(vista);
});

// ───────────────────────── C-FLOTA-REGIMEN: agregar conductores ya registrados, quitar e historial

/** Buscar por nombre, celular, cédula o placa (la lista que pasa el socio se busca línea por línea). */
socioFlota.get('/admin/socios-flota/:id/buscar', async (c) => {
  const u = exigir(c, 'admin');
  const q = (c.req.query('q') ?? '').slice(0, 80);
  c.header('cache-control', 'no-store');
  return c.json({ conductores: await buscarParaFlota(base(c), u, q, accesoDe(c)) });
});

/** Los conductores de la flota (con su semana) y el historial de altas y bajas. */
socioFlota.get('/admin/socios-flota/:id/conductores', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const s = await db
    .prepare('SELECT usuario_id FROM socios_flota WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ usuario_id: string | null }>();
  if (!s) throw new ErrorDatos('Ese Fleet Partner ya no existe.', undefined, 404);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, f.creado_en AS desde FROM flota_socio f JOIN usuarios u ON u.id = f.usuario_id
        WHERE f.socio_id = ? ORDER BY f.creado_en DESC LIMIT 500`,
    )
    .bind(c.req.param('id'))
    .all<{ id: string; nombre: string; desde: string }>();
  const { cuentasDeSemana } = await import('../flotaRegimen');
  const cuentas = await cuentasDeSemana(
    db,
    results.map((r) => r.id),
  );
  c.header('cache-control', 'no-store');
  return c.json({
    conductores: results.map((r) => ({ ...r, cuenta: cuentas.get(r.id) ?? null })),
    historial: await historialFlota(db, c.req.param('id')),
  });
});

socioFlota.post('/admin/socios-flota/:id/conductores', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ usuarioId: z.string().min(1).max(64) }));
  const r = await agregarAFlota(c.env, base(c), {
    socioId: c.req.param('id'),
    usuarioId: d.usuarioId,
    autorId: u.id,
  });
  return c.json({ ok: true, ...r }, 201);
});

/**
 * C-FLEET-PARTNER-VISIBLE: la lista del Fleet Partner, cargada en bloque. Llegan los conductores ya
 * elegidos en el buscador (uno por línea); a cada uno se le da de alta como siempre y a quien no se
 * puede se le dice por qué, sin frenar a los demás.
 */
socioFlota.post('/admin/socios-flota/:id/conductores/lote', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      usuarioIds: z
        .array(z.string().min(1).max(64))
        .min(1)
        .max(TOPE_LOTE_FLOTA, `Son ${TOPE_LOTE_FLOTA} conductores como máximo por vez.`),
    }),
  );
  const r = await agregarLoteAFlota(c.env, base(c), {
    socioId: c.req.param('id'),
    usuarioIds: d.usuarioIds,
    autorId: u.id,
  });
  return c.json(r);
});

socioFlota.delete('/admin/socios-flota/:id/conductores/:usuario', async (c) => {
  const u = exigir(c, 'admin');
  await sacarDeFlota(base(c), {
    socioId: c.req.param('id'),
    usuarioId: c.req.param('usuario'),
    autorId: u.id,
  });
  return c.json({ ok: true });
});

/** El interruptor del cobro semanal de las flotas (Configuración). Apagado de fábrica. */
socioFlota.get('/admin/flota-cobro-semanal', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const f = await db
    .prepare('SELECT actualizado_en FROM config WHERE clave = ?')
    .bind(CLAVE_COBRO_SEMANAL)
    .first<{ actualizado_en: string }>();
  return c.json({
    encendido: await cobroSemanalEncendido(db),
    actualizadoEn: f?.actualizado_en ?? null,
    // C-FLOTA-REGIMEN: desde cuándo cuenta el cobro (UTC); lo de antes es de gracia.
    desde: await cobroDesde(db),
  });
});

socioFlota.put('/admin/flota-cobro-semanal', async (c) => {
  const u = exigir(c, 'admin');
  const { encendido, desde } = await leerCuerpo(
    c,
    z.object({
      encendido: z.boolean(),
      // El día en que empieza a contar el cobro: a las 00:00 de Venezuela (04:00 UTC).
      desde: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe la fecha de inicio como año-mes-día.')
        .optional(),
    }),
  );
  const db = base(c);
  const antes = { encendido: await cobroSemanalEncendido(db), desde: await cobroDesde(db) };
  const desdeNuevo = desde ? `${desde} 04:00:00` : antes.desde;
  const guardar = (clave: string, valor: string) =>
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(clave, valor);
  await db.batch([
    guardar(CLAVE_COBRO_SEMANAL, encendido ? '1' : '0'),
    guardar(CLAVE_COBRO_DESDE, desdeNuevo),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        u.id,
        'flota_cobro_semanal.cambiar',
        `config:${CLAVE_COBRO_SEMANAL}`,
        JSON.stringify(antes),
        JSON.stringify({ encendido, desde: desdeNuevo }),
      ),
  ]);
  return c.json({ encendido, desde: desdeNuevo });
});
