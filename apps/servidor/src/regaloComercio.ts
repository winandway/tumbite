import { formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import { notificar } from './notificaciones';
import { topesSaldoDe, VIGENCIA_REGALO_MAXIMA_DIAS } from './saldoConductores';
import { cuentaRestaurante, saldoRestaurante } from './internacional/pagoComida';
import { paisDeZona } from './internacional/paises';
import { bonoCerradoPara } from './finBono';

/**
 * C-REGALO-COMERCIO-NUEVO (29 nov 2026, orden de Richard por Gerencia, roadmap 0.46) — todos los
 * países con saldo prepago del negocio; encendido en las ciudades abiertas de Venezuela.
 *
 * Igual que el regalo de arranque del conductor: por ciudad (`regalo_comercio_nuevo`: monto,
 * presupuesto, tope de 24 horas, vigencia, encendido), una vez en la vida por negocio
 * (`regalos_comercio_dados`, llave = el negocio), solo negocios NUEVOS (creados desde que se
 * encendió) y en la MISMA sentencia que comprueba el presupuesto y el tope del día. Se da al quedar
 * aprobado (la ruta que aprueba) y la vuelta del reloj entrega lo atrasado. Va al saldo prepago del
 * negocio (libro `restaurante:<id>`, bolsillo `prepago`), con su aviso a la app Divoox Merchant.
 * Las cuentas de prueba (`usuarios.es_prueba`) lo reciben igual, pero no gastan el presupuesto.
 */

const SQL_DADO = `(SELECT COALESCE(SUM(d.monto), 0) FROM regalos_comercio_dados d
   WHERE d.zona_id = g.zona_id AND d.prueba = 0)`;
const SQL_DADO_24H = `(SELECT COALESCE(SUM(d.monto), 0) FROM regalos_comercio_dados d
   WHERE d.zona_id = g.zona_id AND d.prueba = 0 AND d.creado_en > datetime('now', '-1 day'))`;

export type RegaloComercio = {
  zonaId: string;
  zona: string;
  monto: number;
  presupuesto: number;
  topeDiario: number | null;
  vigenciaDias: number | null;
  activo: boolean;
  encendidoEn: string | null;
  dado: number;
  restante: number;
  dadoUltimas24h: number;
  /** Cuántos negocios lo recibieron (con el nombre del campo del regalo del conductor, para el panel). */
  conductores: number;
};

export async function leerRegalosComercio(db: D1Database): Promise<RegaloComercio[]> {
  const { results } = await db
    .prepare(
      `SELECT g.*, z.nombre AS zona, ${SQL_DADO} AS dado, ${SQL_DADO_24H} AS dado24,
              (SELECT COUNT(*) FROM regalos_comercio_dados d WHERE d.zona_id = g.zona_id AND d.prueba = 0) AS negocios
         FROM regalo_comercio_nuevo g LEFT JOIN zonas z ON z.id = g.zona_id ORDER BY z.nombre LIMIT 200`,
    )
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    zonaId: String(r.zona_id),
    zona: String(r.zona ?? r.zona_id),
    monto: Number(r.monto),
    presupuesto: Number(r.presupuesto),
    topeDiario: r.tope_diario == null ? null : Number(r.tope_diario),
    vigenciaDias: r.vigencia_dias == null ? null : Number(r.vigencia_dias),
    activo: Number(r.activo) === 1,
    encendidoEn: (r.encendido_en as string | null) ?? null,
    dado: Number(r.dado),
    restante: Math.max(0, Number(r.presupuesto) - Number(r.dado)),
    dadoUltimas24h: Number(r.dado24),
    conductores: Number(r.negocios),
  }));
}

export async function guardarRegaloComercio(
  db: D1Database,
  p: {
    zonaId: string;
    monto: number;
    presupuesto: number;
    activo: boolean;
    topeDiario: number | null;
    vigenciaDias: number | null;
    autorId: string;
  },
) {
  const zona = await db
    .prepare('SELECT moneda FROM zonas WHERE id = ?')
    .bind(p.zonaId)
    .first<{ moneda: string }>();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zonaId', 422);
  const topes = topesSaldoDe(zona.moneda);
  if (p.monto > topes.regaloNuevoMaximo)
    throw new ErrorDatos(
      'Ese regalo pasa el máximo permitido de Divoox por negocio.',
      'monto',
      422,
    );
  if (p.presupuesto > topes.presupuestoRegaloNuevoMaximo)
    throw new ErrorDatos('Ese presupuesto pasa el máximo permitido de Divoox.', 'presupuesto', 422);
  if (p.topeDiario != null && p.topeDiario < p.monto)
    throw new ErrorDatos(
      'El tope del día tiene que alcanzar al menos para un regalo entero.',
      'topeDiario',
      422,
    );
  if (p.topeDiario != null && p.topeDiario > p.presupuesto)
    throw new ErrorDatos('El tope del día no puede pasar el presupuesto.', 'topeDiario', 422);
  if (
    p.vigenciaDias != null &&
    (p.vigenciaDias < 1 || p.vigenciaDias > VIGENCIA_REGALO_MAXIMA_DIAS)
  )
    throw new ErrorDatos(
      `La vigencia va de 1 a ${VIGENCIA_REGALO_MAXIMA_DIAS} días.`,
      'vigenciaDias',
      422,
    );
  const antes = (await leerRegalosComercio(db)).find((r) => r.zonaId === p.zonaId) ?? null;
  if (p.presupuesto < (antes?.dado ?? 0))
    throw new ErrorDatos(
      'El presupuesto no puede quedar por debajo de lo que ya se regaló.',
      'presupuesto',
      422,
    );
  if (p.activo && p.presupuesto - (antes?.dado ?? 0) < p.monto)
    throw new ErrorDatos(
      'Este regalo no tiene presupuesto. Súbele el presupuesto para encenderlo.',
      'presupuesto',
      409,
    );
  await db
    .prepare(
      `INSERT INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, actualizado_por, tope_diario, vigencia_dias, encendido_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') END)
       ON CONFLICT(zona_id) DO UPDATE SET monto = excluded.monto, presupuesto = excluded.presupuesto,
         activo = excluded.activo, actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now'),
         tope_diario = excluded.tope_diario, vigencia_dias = excluded.vigencia_dias,
         -- C-REGALO-ENCENDIDO-FIJO: como el del conductor, la fecha del primer encendido no se mueve.
         encendido_en = CASE WHEN regalo_comercio_nuevo.encendido_en IS NOT NULL THEN regalo_comercio_nuevo.encendido_en
                             WHEN excluded.activo = 0 THEN NULL
                             ELSE datetime('now') END`,
    )
    .bind(
      p.zonaId,
      p.monto,
      p.presupuesto,
      p.activo ? 1 : 0,
      p.autorId,
      p.topeDiario,
      p.vigenciaDias,
      p.activo ? 1 : 0,
    )
    .run();
  const despues = (await leerRegalosComercio(db)).find((r) => r.zonaId === p.zonaId) ?? null;
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      p.autorId,
      'regalo_comercio_nuevo',
      `regalo-comercio-nuevo:${p.zonaId}`,
      antes ? JSON.stringify(antes) : null,
      JSON.stringify(despues),
    )
    .run();
  return despues;
}

/**
 * Da el regalo de bienvenida al negocio aprobado (una vez en la vida). Devuelve lo regalado (0 si no
 * tocaba). Nunca lanza: quien aprueba no se frena por esto.
 */
export async function darRegaloComercioNuevo(
  env: Env | undefined,
  db: D1Database,
  restauranteId: string,
): Promise<number> {
  try {
    const r = await db
      .prepare(
        `SELECT r.id, r.zona_id, r.estado, r.dueno_id, r.creado_en, COALESCE(u.es_prueba, 0) AS prueba
           FROM restaurantes r LEFT JOIN usuarios u ON u.id = r.dueno_id WHERE r.id = ?`,
      )
      .bind(restauranteId)
      .first<{
        id: string;
        zona_id: string | null;
        estado: string;
        dueno_id: string;
        creado_en: string;
        prueba: number;
      }>();
    if (!r || r.estado !== 'aprobado' || !r.zona_id) return 0;
    // C-FIN-BONO-12DIC: el corte de los comercios (sin fecha mientras Richard no decida).
    if (await bonoCerradoPara(db, 'comercios', r.creado_en)) return 0;
    const g = await db
      .prepare('SELECT monto FROM regalo_comercio_nuevo WHERE zona_id = ? AND activo = 1')
      .bind(r.zona_id)
      .first<{ monto: number }>();
    if (!g) return 0;
    const { pais, moneda } = await paisDeZona(db, r.zona_id);
    const monto = Math.min(Number(g.monto), topesSaldoDe(moneda).regaloNuevoMaximo);
    if (!(monto > 0)) return 0;
    const prueba = Number(r.prueba) === 1 ? 1 : 0;
    const libroId = crypto.randomUUID();
    const [ins] = await db.batch([
      // Una sola sentencia: encendido, negocio nuevo, una vez, presupuesto y tope del día.
      db
        .prepare(
          `INSERT OR IGNORE INTO regalos_comercio_dados (restaurante_id, zona_id, pais, moneda, monto, prueba, libro_id, vence_en)
           SELECT ?1, g.zona_id, ?2, ?3, ?4, ?5, ?8,
                  CASE WHEN g.vigencia_dias IS NULL THEN NULL ELSE datetime('now', '+' || g.vigencia_dias || ' days') END
             FROM regalo_comercio_nuevo g
            WHERE g.zona_id = ?6 AND g.activo = 1
              AND ?7 >= COALESCE(g.encendido_en, g.actualizado_en)
              AND (?5 = 1 OR ${SQL_DADO} + ?4 <= g.presupuesto)
              AND (?5 = 1 OR g.tope_diario IS NULL OR ${SQL_DADO_24H} + ?4 <= g.tope_diario)`,
        )
        .bind(r.id, pais, moneda, monto, prueba, r.zona_id, r.creado_en, libroId),
      db
        .prepare(
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?1, ?2, 'prepago', ?3, ?4, ?5, 'carga_regalo_restaurante', ?6
            WHERE EXISTS (SELECT 1 FROM regalos_comercio_dados WHERE restaurante_id = ?7 AND libro_id = ?1)`,
        )
        .bind(
          libroId,
          cuentaRestaurante(r.id),
          pais,
          moneda,
          monto,
          `regalo-comercio:${r.id}`,
          r.id,
        ),
      // Presupuesto agotado: el regalo de la ciudad se apaga solo.
      db
        .prepare(
          `UPDATE regalo_comercio_nuevo SET activo = 0, actualizado_en = datetime('now')
            WHERE zona_id = ? AND activo = 1 AND ${SQL_DADO.replaceAll('g.zona_id', 'regalo_comercio_nuevo.zona_id')} + monto > presupuesto`,
        )
        .bind(r.zona_id),
    ]);
    if (!ins?.meta.changes) return 0;
    if (env)
      await notificar(env, db, { id: r.dueno_id, app: 'restaurante' }, (i) => ({
        titulo:
          i === 'en'
            ? `We gave you ${formatearMonto(monto, moneda, 'en')} in balance`
            : `Te regalamos ${formatearMonto(monto, moneda, 'es')} de saldo`,
        cuerpo:
          i === 'en'
            ? 'Welcome to Divoox Merchant. Your business is approved and the gift is already in your balance.'
            : 'Bienvenido a Divoox Merchant. Tu negocio quedó aprobado y el regalo ya está en tu saldo.',
        datos: { tipo: 'saldo_recargado' },
        canal: 'dinero',
      })).catch((e: unknown) => console.error('regalo comercio: aviso', e));
    return monto;
  } catch (e) {
    console.error('regalo comercio: no se pudo dar', restauranteId, String(e));
    return 0;
  }
}

/**
 * La vuelta del reloj (cada hora): entrega lo atrasado a los negocios aprobados que no lo recibieron
 * (de a 25) y vence el regalo que pasó su fecha (lo que quede de él, sin tocar lo recargado).
 */
export async function regalosComercioAtrasados(env: Env | undefined, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.id FROM restaurantes r JOIN regalo_comercio_nuevo g ON g.zona_id = r.zona_id AND g.activo = 1
        WHERE r.estado = 'aprobado' AND r.creado_en >= COALESCE(g.encendido_en, g.actualizado_en)
          AND NOT EXISTS (SELECT 1 FROM regalos_comercio_dados d WHERE d.restaurante_id = r.id)
        ORDER BY r.creado_en LIMIT 25`,
    )
    .all<{ id: string }>();
  let dados = 0;
  for (const f of results) if (await darRegaloComercioNuevo(env, db, f.id)) dados++;
  const { results: vencidos } = await db
    .prepare(
      `SELECT restaurante_id, pais, moneda, monto FROM regalos_comercio_dados
        WHERE vence_en IS NOT NULL AND vence_en < datetime('now') AND vencido_en IS NULL LIMIT 25`,
    )
    .all<{ restaurante_id: string; pais: string; moneda: string; monto: number }>();
  for (const v of vencidos) {
    const saldo = await saldoRestaurante(db, v.restaurante_id, v.pais, v.moneda);
    const quitar = Math.max(0, Math.min(Number(v.monto), saldo));
    await db.batch([
      db
        .prepare(
          `UPDATE regalos_comercio_dados SET vencido_en = datetime('now'), vencido = ? WHERE restaurante_id = ? AND vencido_en IS NULL`,
        )
        .bind(quitar, v.restaurante_id),
      db
        .prepare(
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           SELECT ?, ?, 'prepago', ?, ?, ?, 'vence_regalo_restaurante', ? WHERE ? > 0`,
        )
        .bind(
          crypto.randomUUID(),
          cuentaRestaurante(v.restaurante_id),
          v.pais,
          v.moneda,
          -quitar,
          `regalo-comercio-vence:${v.restaurante_id}`,
          quitar,
        ),
    ]);
  }
  return { dados, vencidos: vencidos.length };
}
