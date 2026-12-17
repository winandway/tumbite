import { Hono } from 'hono';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { z } from 'zod';
import {
  anularCargosEnLote,
  anularDeudaPasajero,
  esquemaReglasCancelacion,
  guardarReglasCancelacion,
  leerReglasCancelacion,
} from '../cancelacionCredito';

/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026) — todos los países. El tablero de cancelaciones
 * del superadmin: cuántas hubo, cuánto se acreditó a los conductores, cuánto se cobró de las deudas y
 * quiénes tienen más strikes; y las reglas (aviso de strikes, borrón tras N viajes y la suspensión,
 * apagada hasta que el equipo la encienda). Mirar no escribe.
 */
export const cancelacionesAdmin = new Hono<{ Bindings: Env; Variables: Variables }>();

cancelacionesAdmin.get('/admin/cancelaciones-viaje', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const dias = Math.min(90, Math.max(1, Number(c.req.query('dias') ?? 30) || 30));
  const desde = `-${dias} days`;
  const reglas = await leerReglasCancelacion(db);
  const resumen = await db
    .prepare(
      `SELECT d.moneda,
              COUNT(*) AS cuantas,
              SUM(d.motivo = 'cancelacion') AS cancelaciones,
              SUM(d.motivo = 'no_se_presento') AS no_se_presento,
              SUM(CASE WHEN EXISTS (SELECT 1 FROM libro l WHERE l.referencia = 'cancelacion-credito:' || d.id)
                       THEN d.monto ELSE 0 END) AS acreditado,
              SUM(CASE WHEN d.estado = 'cobrada' THEN d.monto ELSE 0 END) AS cobrado,
              SUM(CASE WHEN d.estado = 'pendiente' THEN d.monto ELSE 0 END) AS pendiente
         FROM deudas_pasajero d
         JOIN usuarios u ON u.id = d.cliente_id AND u.es_prueba = 0
        WHERE d.creado_en >= datetime('now', ?)
        GROUP BY d.moneda`,
    )
    .bind(desde)
    .all<{
      moneda: string;
      cuantas: number;
      cancelaciones: number;
      no_se_presento: number;
      acreditado: number;
      cobrado: number;
      pendiente: number;
    }>();
  // Los que más cancelan (strikes del período; el borrón por viajes se ve en la ficha de cada uno).
  const { results: top } = await db
    .prepare(
      `SELECT d.cliente_id AS id, u.nombre, COUNT(*) AS strikes, SUM(CASE WHEN d.estado = 'pendiente' THEN d.monto ELSE 0 END) AS debe,
              MAX(d.moneda) AS moneda, MAX(d.creado_en) AS ultima
         FROM deudas_pasajero d JOIN usuarios u ON u.id = d.cliente_id AND u.es_prueba = 0
        WHERE d.creado_en >= datetime('now', ?) AND d.estado <> 'perdonada'
        GROUP BY d.cliente_id ORDER BY strikes DESC, ultima DESC LIMIT 20`,
    )
    .bind(desde)
    .all<{
      id: string;
      nombre: string;
      strikes: number;
      debe: number;
      moneda: string;
      ultima: string;
    }>();
  // Las deudas una por una (las 50 más recientes): de aquí sale el botón «Anular cargo». Estado
  // 'perdonada' = ya anulada. Mirar no escribe.
  const { results: lista } = await db
    .prepare(
      `SELECT d.id, d.cliente_id, u.nombre AS cliente, d.motivo, d.monto, d.moneda, d.estado,
              d.operacion_id, d.creado_en, cu.nombre AS conductor
         FROM deudas_pasajero d
         JOIN usuarios u ON u.id = d.cliente_id AND u.es_prueba = 0
         LEFT JOIN usuarios cu ON cu.id = d.conductor_id
        WHERE d.creado_en >= datetime('now', ?)
        ORDER BY d.creado_en DESC LIMIT 50`,
    )
    .bind(desde)
    .all<{
      id: string;
      cliente_id: string;
      cliente: string;
      motivo: string;
      monto: number;
      moneda: string;
      estado: string;
      operacion_id: string | null;
      creado_en: string;
      conductor: string | null;
    }>();
  c.header('Cache-Control', 'no-store');
  return c.json({
    dias,
    reglas,
    deudas: lista.map((x) => ({
      id: x.id,
      clienteId: x.cliente_id,
      cliente: x.cliente,
      motivo: x.motivo,
      monto: Number(x.monto),
      moneda: x.moneda,
      estado: x.estado,
      operacionId: x.operacion_id,
      conductor: x.conductor,
      creadoEn: x.creado_en,
    })),
    porMoneda: resumen.results.map((r) => ({
      moneda: r.moneda,
      cuantas: Number(r.cuantas),
      cancelaciones: Number(r.cancelaciones),
      noSePresento: Number(r.no_se_presento),
      acreditado: Number(r.acreditado),
      cobrado: Number(r.cobrado),
      pendiente: Number(r.pendiente),
    })),
    masStrikes: top.map((t) => ({ ...t, strikes: Number(t.strikes), debe: Number(t.debe) })),
  });
});

cancelacionesAdmin.put('/admin/cancelaciones-viaje/reglas', async (c) => {
  const u = exigir(c, 'admin');
  const reglas = await leerCuerpo(c, esquemaReglasCancelacion);
  return c.json({ reglas: await guardarReglasCancelacion(base(c), reglas, u.id) });
});

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026): anular una penalización que no le correspondía al pasajero y
 * devolver el dinero (al conductor que la cobró en mano y, si la pagó, al pasajero). Una vez por deuda.
 */
cancelacionesAdmin.post('/admin/deudas-pasajero/:id/anular', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      motivo: z.string().trim().min(10).max(300),
      devolverAlPasajero: z.boolean().default(true),
    }),
  );
  const r = await anularDeudaPasajero(c.env, base(c), {
    deudaId: c.req.param('id'),
    motivo: d.motivo,
    devolverAlPasajero: d.devolverAlPasajero,
    autorId: u.id,
  });
  return c.json(r);
});

/**
 * C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026, orden de Richard): quitar de una vez todas las sanciones que
 * ya existen. `pendientes` = nadie debe nada; `cobradas` = se anulan y se devuelve como Saldo Divoox.
 */
cancelacionesAdmin.post('/admin/deudas-pasajero/anular-todas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      alcance: z.enum(['pendientes', 'cobradas']),
      motivo: z.string().trim().min(10).max(300),
    }),
  );
  return c.json(await anularCargosEnLote(c.env, base(c), { ...d, autorId: u.id }));
});
