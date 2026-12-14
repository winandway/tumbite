import { formatearMonto, telefonoCanonico } from '@tumbite/compartido';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import { notificar } from './notificaciones';
import { topesSaldoDe } from './saldoConductores';
import { cuentaRestaurante } from './internacional/pagoComida';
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
 *
 * C-REGALO-COMERCIO-UN-CELULAR (13 dic 2026, Gerencia tras ver «Villa Recarga» dos veces) — todos los
 * países. Además de una vez por negocio, una vez por CELULAR: el del dueño y el del negocio, en su forma
 * única (`telefonoCanonico`). Si ese celular ya recibió el regalo con otro negocio, este no lo recibe;
 * queda anotado en `regalos_comercio_negados` (sin el número), la ficha del negocio dice por qué y el
 * reloj no lo vuelve a intentar. Lo ya dado antes no se toca. Las cuentas de prueba se comparan solo
 * entre ellas.
 *
 * C-REGALO-COMERCIO-NO-VENCE (12 dic 2026, palabras de Richard: «si los usa, vale, si no, pues quedan
 * allí cargados») — todos los países. El regalo del negocio NO vence: se da sin fecha, la vigencia de
 * la regla ya no se guarda, y la vuelta del reloj le quita la fecha a los que se dieron con ella.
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
      // C-REGALO-COMERCIO-NO-VENCE: la vigencia ya no se guarda (el regalo no vence).
      null,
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

/** Lo que hace falta para leer los celulares de un negocio (el del dueño y el del negocio). */
type FilaCelulares = {
  id: string;
  nombre: string;
  zona_id: string | null;
  estado: string;
  prueba: number;
  rtel: string | null;
  utel: string | null;
  ucan: string | null;
  pais: string | null;
  /** C-REGALO-COMERCIO-UNA-PERSONA: la persona dueña (cuenta única) y su celular personal. */
  persona_id?: string | null;
  ptel?: string | null;
  pcan?: string | null;
};
export const SQL_CELULARES_COMERCIO = `SELECT r.id, r.nombre, r.zona_id, r.estado, COALESCE(u.es_prueba, 0) AS prueba,
       r.telefono AS rtel, u.telefono AS utel, u.telefono_canonico AS ucan, z.pais,
       dn.persona_id, p.telefono AS ptel, p.telefono_canonico AS pcan
  FROM restaurantes r LEFT JOIN usuarios u ON u.id = r.dueno_id LEFT JOIN zonas z ON z.id = r.zona_id
  LEFT JOIN duenos_negocio dn ON dn.negocio_id = r.dueno_id LEFT JOIN usuarios p ON p.id = dn.persona_id`;

/**
 * C-REGALO-COMERCIO-UN-CELULAR: los celulares de un negocio en su forma única (sin repetir).
 * C-REGALO-COMERCIO-UNA-PERSONA (14 dic 2026, Gerencia: dos «Villa Recarga» de Yuswaldo con 5 $ cada
 * uno): también la persona dueña (`persona:<id>`, la de la cuenta única) y su celular personal. La misma
 * persona con dos negocios y dos números distintos recibe el regalo una sola vez.
 */
export function celularesDeComercio(
  f: Pick<FilaCelulares, 'rtel' | 'utel' | 'ucan' | 'pais' | 'persona_id' | 'ptel' | 'pcan'>,
) {
  const s = new Set<string>();
  const dueno = f.ucan || telefonoCanonico(f.utel, f.pais);
  if (dueno) s.add(dueno);
  const negocio = telefonoCanonico(f.rtel, f.pais);
  if (negocio) s.add(negocio);
  if (f.persona_id) s.add(`persona:${f.persona_id}`);
  const persona = f.pcan || telefonoCanonico(f.ptel ?? null, f.pais);
  if (persona) s.add(persona);
  return [...s];
}

/**
 * C-REGALO-COMERCIO-UN-CELULAR: el otro negocio (del mismo tipo de cuenta, real o de prueba) que ya
 * recibió el regalo con alguno de los celulares de este. Null si ninguno.
 */
export async function celularYaRegalado(
  db: D1Database,
  restauranteId: string,
  prueba: number,
): Promise<{ id: string; nombre: string } | null> {
  const yo = await db
    .prepare(`${SQL_CELULARES_COMERCIO} WHERE r.id = ?`)
    .bind(restauranteId)
    .first<FilaCelulares>();
  const mios = new Set(yo ? celularesDeComercio(yo) : []);
  if (!mios.size) return null;
  const { results } = await db
    .prepare(
      `${SQL_CELULARES_COMERCIO} JOIN regalos_comercio_dados d ON d.restaurante_id = r.id
        WHERE d.prueba = ? AND r.id != ? ORDER BY d.creado_en LIMIT 5000`,
    )
    .bind(prueba, restauranteId)
    .all<FilaCelulares>();
  const otro = results.find((f) => celularesDeComercio(f).some((c) => mios.has(c)));
  return otro ? { id: otro.id, nombre: otro.nombre } : null;
}

export type EstadoRegaloComercio = {
  dado: { monto: number; moneda: string; fecha: string } | null;
  negado: {
    motivo: 'mismo_celular';
    otroId: string | null;
    otroNombre: string | null;
    fecha: string;
  } | null;
};

/** C-REGALO-COMERCIO-UN-CELULAR: para la ficha del negocio, si recibió el regalo o por qué no. */
export async function estadoRegaloComercio(
  db: D1Database,
  restauranteId: string,
): Promise<EstadoRegaloComercio> {
  const d = await db
    .prepare('SELECT monto, moneda, creado_en FROM regalos_comercio_dados WHERE restaurante_id = ?')
    .bind(restauranteId)
    .first<{ monto: number; moneda: string; creado_en: string }>();
  if (d)
    return { dado: { monto: Number(d.monto), moneda: d.moneda, fecha: d.creado_en }, negado: null };
  const n = await db
    .prepare(
      `SELECT n.otro_restaurante_id AS otro_id, o.nombre AS otro_nombre, n.creado_en
         FROM regalos_comercio_negados n LEFT JOIN restaurantes o ON o.id = n.otro_restaurante_id
        WHERE n.restaurante_id = ?`,
    )
    .bind(restauranteId)
    .first<{ otro_id: string | null; otro_nombre: string | null; creado_en: string }>();
  return {
    dado: null,
    negado: n
      ? {
          motivo: 'mismo_celular',
          otroId: n.otro_id,
          otroNombre: n.otro_nombre,
          fecha: n.creado_en,
        }
      : null,
  };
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
      .prepare(
        `SELECT monto, COALESCE(encendido_en, actualizado_en) AS desde
           FROM regalo_comercio_nuevo WHERE zona_id = ? AND activo = 1`,
      )
      .bind(r.zona_id)
      .first<{ monto: number; desde: string }>();
    if (!g) return 0;
    const { pais, moneda } = await paisDeZona(db, r.zona_id);
    const monto = Math.min(Number(g.monto), topesSaldoDe(moneda).regaloNuevoMaximo);
    if (!(monto > 0)) return 0;
    const prueba = Number(r.prueba) === 1 ? 1 : 0;
    // C-REGALO-COMERCIO-UN-CELULAR: solo se mira el celular de un negocio nuevo que todavía no lo tiene.
    if (String(r.creado_en) < String(g.desde)) return 0;
    const ya = await db
      .prepare('SELECT 1 AS si FROM regalos_comercio_dados WHERE restaurante_id = ?')
      .bind(r.id)
      .first<{ si: number }>();
    if (ya) return 0;
    const choque = await celularYaRegalado(db, r.id, prueba);
    if (choque) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO regalos_comercio_negados (restaurante_id, motivo, otro_restaurante_id)
           VALUES (?, 'mismo_celular', ?)`,
        )
        .bind(r.id, choque.id)
        .run();
      return 0;
    }
    const libroId = crypto.randomUUID();
    const [ins] = await db.batch([
      // Una sola sentencia: encendido, negocio nuevo, una vez, presupuesto y tope del día.
      db
        .prepare(
          `INSERT OR IGNORE INTO regalos_comercio_dados (restaurante_id, zona_id, pais, moneda, monto, prueba, libro_id, vence_en)
           SELECT ?1, g.zona_id, ?2, ?3, ?4, ?5, ?8, NULL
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
          AND NOT EXISTS (SELECT 1 FROM regalos_comercio_negados n WHERE n.restaurante_id = r.id)
        ORDER BY r.creado_en LIMIT 25`,
    )
    .all<{ id: string }>();
  let dados = 0;
  for (const f of results) if (await darRegaloComercioNuevo(env, db, f.id)) dados++;
  const sinFecha = await quitarVencimientoRegalosComercio(db);
  return { dados, vencidos: 0, sinFecha };
}

/**
 * C-REGALO-COMERCIO-NO-VENCE: la migración que corre sola. A los regalos ya dados que todavía no
 * vencieron les quita la fecha, y a las reglas de ciudad, la vigencia. Sin nada que cambiar, solo lee
 * (dos lecturas de una fila). Devuelve cuántos regalos quedaron sin fecha.
 */
export async function quitarVencimientoRegalosComercio(db: D1Database): Promise<number> {
  const f = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM regalos_comercio_dados WHERE vence_en IS NOT NULL AND vencido_en IS NULL) AS dados,
              EXISTS (SELECT 1 FROM regalo_comercio_nuevo WHERE vigencia_dias IS NOT NULL) AS reglas`,
    )
    .first<{ dados: number; reglas: number }>();
  let n = 0;
  if (Number(f?.dados) === 1)
    n = (
      await db
        .prepare(
          'UPDATE regalos_comercio_dados SET vence_en = NULL WHERE vence_en IS NOT NULL AND vencido_en IS NULL',
        )
        .run()
    ).meta.changes;
  if (Number(f?.reglas) === 1)
    await db
      .prepare(
        'UPDATE regalo_comercio_nuevo SET vigencia_dias = NULL WHERE vigencia_dias IS NOT NULL',
      )
      .run();
  return n;
}
