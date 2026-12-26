import { sqlEnFlota, sqlPausaCorte, sqlTopeFlota } from './flotaRegimen';
import { saldoLibro } from './internacional/libro';
import { porCobrarRegalos } from './regalosDivoox';
import { sqlGanancias } from './retirable';
import { regalosASaldo } from './saldoConductores';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard: «es el pan de cada día… quiero financiarlo»). Si al
 * conductor no le alcanza el saldo para la COMISIÓN de Divoox de una carrera (nunca el precio del
 * viaje: el pasajero le paga en mano), Divoox se la financia: su saldo prepago puede quedar en
 * negativo hasta el límite de su ciudad. Orden de cobro: 1) su saldo; 2) sus ganancias en la app,
 * solas y sin preguntar (la misma pasada de «Pasar a mi saldo», C-GANANCIAS-A-SALDO); 3) el crédito.
 * Cada ganancia nueva paga primero la deuda. El crédito nunca se retira (no es dinero suyo: solo
 * deja el saldo bajo cero) y no aplica a quien tiene un retiro pendiente o alertas de fraude.
 * Referencias (inDrive, DiDi, Yango): docs/investigaciones-rea/2026-12-08-credito-conductor.md.
 */

/** De fábrica: 10 USD por conductor donde el saldo va en dólares. En otra moneda, 0 hasta fijarlo. */
export const LIMITE_CREDITO_FABRICA = 1_000;

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026): las alertas que son de OPERACIÓN y no de fraude. Viven en
 * la misma tabla para que el equipo las vea en un solo lugar, pero olvidar «Iniciar viaje» no le quita el
 * crédito a nadie (y sin crédito tampoco le llegan las ofertas).
 */
export const ALERTAS_SIN_CASTIGO = [
  'rodando_sin_iniciar',
  'inicio_tarde',
  'cobro_viaje_en_revision',
] as const;
const SIN_CASTIGO = ALERTAS_SIN_CASTIGO.map((t) => `'${t}'`).join(', ');

/**
 * SQL: el límite de crédito del conductor (`u`, la columna o el parámetro con su id) en su ciudad.
 * 0 si tiene un retiro pendiente, alertas antifraude de los últimos 30 días, un regalo en revisión o
 * si nunca tuvo saldo (una cuenta recién creada no arranca a crédito: es para seguir trabajando cuando
 * se le acaba el saldo, como en Puerto Ordaz).
 * C-FLOTA-REGIMEN: en la flota de un Socio de Flota trabaja sin recargar: su límite es el tope de la
 * flota (50 USD por carro) aunque nunca haya tenido saldo, y 0 mientras esté pausado por el corte del
 * jueves (solo con el cobro semanal encendido). Los frenos antifraude de arriba valen igual.
 */
export const sqlLimiteCredito = (u: string) => `COALESCE((SELECT CASE
    WHEN EXISTS (SELECT 1 FROM retiros_pago_movil cr_r WHERE cr_r.conductor_id = ${u} AND cr_r.estado = 'pendiente') THEN 0
    WHEN EXISTS (SELECT 1 FROM alertas_regalo cr_a WHERE cr_a.conductor_id = ${u} AND cr_a.tipo NOT IN (${SIN_CASTIGO}) AND cr_a.creado_en > datetime('now', '-30 days')) THEN 0
    WHEN EXISTS (SELECT 1 FROM regalos_en_revision cr_v WHERE cr_v.conductor_id = ${u} AND cr_v.estado = 'pendiente') THEN 0
    WHEN ${sqlEnFlota(u)} THEN CASE WHEN ${sqlPausaCorte(u)} THEN 0 ELSE ${sqlTopeFlota('cr_z.moneda')} END
    WHEN NOT EXISTS (SELECT 1 FROM libro cr_l WHERE cr_l.cuenta_id = ${u} AND cr_l.bolsillo = 'prepago' AND cr_l.monto > 0) THEN 0
    ELSE COALESCE(cr_c.limite, CASE WHEN cr_z.moneda = 'USD' THEN ${LIMITE_CREDITO_FABRICA} ELSE 0 END) END
    FROM repartidores cr_d JOIN zonas cr_z ON cr_z.id = cr_d.zona_id
    LEFT JOIN credito_conductor_ciudad cr_c ON cr_c.zona_id = cr_z.id
   WHERE cr_d.usuario_id = ${u}), 0)`;

/** El límite de crédito de UN conductor (0 si no aplica). Solo lee. */
export async function limiteCredito(db: D1Database, conductorId: string): Promise<number> {
  const f = await db
    .prepare(`SELECT ${sqlLimiteCredito('?1')} AS l`)
    .bind(conductorId)
    .first<{ l: number }>();
  return Math.max(0, Number(f?.l ?? 0));
}

/**
 * Lo que puede usar cada conductor para una comisión, de una sola lectura: su saldo, sus ganancias
 * en la app y su crédito. La usan el reparto (a quién se le ofrece) y «puede trabajar».
 */
export async function poderParaComision(
  db: D1Database,
  ids: readonly string[],
  pais: string,
  moneda: string,
): Promise<Map<string, number>> {
  const lista = [...new Set(ids)];
  if (!lista.length) return new Map();
  const { results } = await db
    .prepare(
      `SELECT pg.value AS id,
              (SELECT COALESCE(SUM(l.monto), 0) FROM libro l
                WHERE l.cuenta_id = pg.value AND l.bolsillo = 'prepago' AND l.pais = ?2 AND l.moneda = ?3) AS saldo,
              MAX(0, ${sqlGanancias('pg.value')}) AS ganancias,
              ${sqlLimiteCredito('pg.value')} AS credito
         FROM json_each(?1) pg`,
    )
    .bind(JSON.stringify(lista), pais, moneda)
    .all<{ id: string; saldo: number; ganancias: number; credito: number }>();
  return new Map(
    results.map((r) => [
      r.id,
      Number(r.saldo) + Number(r.ganancias ?? 0) + Math.max(0, Number(r.credito ?? 0)),
    ]),
  );
}

export type EstadoCredito = {
  /** Hasta cuánto puede quedar en negativo (0: no tiene crédito). */
  limite: number;
  /** Lo que le debe a Divoox: lo que su saldo está bajo cero. */
  debe: number;
  /** Lo que le queda de crédito. */
  disponible: number;
  /** Lo que tiene en ganancias para pagar la deuda con un toque. */
  ganancias: number;
};

/** El crédito de un conductor, para Driver. Solo lee. */
export async function estadoCredito(
  db: D1Database,
  conductorId: string,
  pais: string,
  moneda: string,
): Promise<EstadoCredito> {
  const [limite, saldo, pendiente] = await Promise.all([
    limiteCredito(db, conductorId),
    saldoLibro(db, conductorId, 'prepago', pais, moneda),
    porCobrarRegalos(db, conductorId),
  ]);
  const debe = Math.max(0, -saldo);
  return {
    limite,
    debe,
    disponible: Math.max(0, limite - debe),
    ganancias: pendiente && pendiente.moneda === moneda ? pendiente.monto : 0,
  };
}

/**
 * Pasa de sus ganancias al saldo lo que haga falta (nunca más de lo que tiene), sin preguntar.
 * `hasta`: el saldo al que se quiere llegar (la comisión, o 0 para pagar la deuda). Devuelve lo pasado.
 */
async function gananciasHasta(
  db: D1Database,
  conductorId: string,
  pais: string,
  moneda: string,
  hasta: number,
): Promise<number> {
  const saldo = await saldoLibro(db, conductorId, 'prepago', pais, moneda);
  const falta = hasta - saldo;
  if (falta <= 0) return 0;
  const pendiente = await porCobrarRegalos(db, conductorId);
  if (!pendiente || pendiente.monto <= 0 || pendiente.moneda !== moneda) return 0;
  try {
    return (await regalosASaldo(db, conductorId, Math.min(falta, pendiente.monto))).monto;
  } catch (e) {
    // Dos toques a la vez o ganancias que ya salieron: se sigue con el crédito, sin pasar de más.
    console.warn('credito: ganancias a saldo', e);
    return 0;
  }
}

/**
 * Antes de apartar una comisión: si el saldo no alcanza, primero sus ganancias (solas). Devuelve el
 * crédito con el que se puede apartar (el piso del saldo es menos ese límite).
 */
export async function prepararComision(
  db: D1Database,
  p: { conductorId: string; pais: string; moneda: string; monto: number },
): Promise<number> {
  await gananciasHasta(db, p.conductorId, p.pais, p.moneda, p.monto);
  return limiteCredito(db, p.conductorId);
}

/** Cada ganancia nueva paga primero la deuda: lo que esté bajo cero se cubre con sus ganancias. */
export async function pagarDeudaConGanancias(
  db: D1Database,
  conductorId: string,
  pais: string,
  moneda: string,
): Promise<number> {
  return gananciasHasta(db, conductorId, pais, moneda, 0);
}

/** El aviso cuando la comisión pasaría el límite: claro y amable, con qué hacer. */
export const TEXTO_LIMITE_CREDITO = {
  viaje:
    'Llegaste al límite de tu crédito con Divoox. Paga tu deuda con tus ganancias o recarga para seguir tomando carreras.',
  pedido:
    'Llegaste al límite de tu crédito con Divoox. Paga tu deuda con tus ganancias o recarga para seguir tomando pedidos.',
};

/** El país y la moneda del saldo de un conductor (los de su ciudad). */
export async function monedaDeConductor(db: D1Database, conductorId: string) {
  return db
    .prepare(
      'SELECT z.pais, z.moneda FROM repartidores d JOIN zonas z ON z.id = d.zona_id WHERE d.usuario_id = ?',
    )
    .bind(conductorId)
    .first<{ pais: string; moneda: string }>();
}

/** Al terminar un trabajo: lo que ganó paga primero lo que debe. Nunca frena el cierre. */
export async function pagarDeudaAlGanar(db: D1Database, conductorId: string): Promise<number> {
  try {
    const z = await monedaDeConductor(db, conductorId);
    if (!z) return 0;
    if ((await saldoLibro(db, conductorId, 'prepago', z.pais, z.moneda)) >= 0) return 0;
    return await pagarDeudaConGanancias(db, conductorId, z.pais, z.moneda);
  } catch (e) {
    console.error('credito: pagar la deuda al ganar', e);
    return 0;
  }
}

export type Deudor = {
  conductorId: string;
  nombre: string;
  telefono: string | null;
  zonaId: string;
  ciudad: string;
  moneda: string;
  debe: number;
  limite: number;
  /** Sus ganancias en la app, que pagarán la deuda en cuanto entren o con un toque. */
  ganancias: number;
};

/**
 * Quién debe y cuánto (saldo prepago bajo cero), lo más alto primero. `zonaId` limita a una ciudad
 * (el Gerente de Zona solo ve la suya). Solo lee.
 */
export async function deudores(db: D1Database, zonaId?: string): Promise<Deudor[]> {
  const { results } = await db
    .prepare(
      `WITH s AS (
         SELECT l.cuenta_id, l.moneda, SUM(l.monto) AS saldo FROM libro l
           JOIN repartidores d ON d.usuario_id = l.cuenta_id
           JOIN zonas z ON z.id = d.zona_id AND z.pais = l.pais AND z.moneda = l.moneda
          WHERE l.bolsillo = 'prepago' AND (?1 IS NULL OR d.zona_id = ?1)
          GROUP BY l.cuenta_id, l.moneda HAVING SUM(l.monto) < 0)
       SELECT s.cuenta_id AS id, u.nombre, u.telefono, d.zona_id, z.nombre AS ciudad, s.moneda, -s.saldo AS debe,
              ${sqlLimiteCredito('s.cuenta_id')} AS limite, MAX(0, ${sqlGanancias('s.cuenta_id')}) AS ganancias
         FROM s JOIN usuarios u ON u.id = s.cuenta_id
         JOIN repartidores d ON d.usuario_id = s.cuenta_id JOIN zonas z ON z.id = d.zona_id
        ORDER BY debe DESC LIMIT 500`,
    )
    .bind(zonaId ?? null)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    conductorId: String(r.id),
    nombre: String(r.nombre ?? ''),
    telefono: r.telefono == null ? null : String(r.telefono),
    zonaId: String(r.zona_id),
    ciudad: String(r.ciudad ?? ''),
    moneda: String(r.moneda),
    debe: Number(r.debe),
    limite: Number(r.limite ?? 0),
    ganancias: Number(r.ganancias ?? 0),
  }));
}

/** El límite de cada ciudad (con su valor de fábrica si nadie lo cambió). Solo lee. */
export async function limitesPorCiudad(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais, z.moneda, cc.limite, cc.actualizado_en
         FROM zonas z LEFT JOIN credito_conductor_ciudad cc ON cc.zona_id = z.id
        ORDER BY z.pais, z.nombre`,
    )
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    zonaId: String(r.id),
    ciudad: String(r.nombre ?? ''),
    pais: String(r.pais),
    moneda: String(r.moneda),
    limite:
      r.limite == null
        ? String(r.moneda) === 'USD'
          ? LIMITE_CREDITO_FABRICA
          : 0
        : Number(r.limite),
    deFabrica: r.limite == null,
    actualizadoEn: r.actualizado_en == null ? null : String(r.actualizado_en),
  }));
}

/** El equipo cambia el límite de una ciudad (0 lo apaga). */
export async function guardarLimiteCiudad(
  db: D1Database,
  p: { zonaId: string; limite: number; autorId: string },
) {
  await db
    .prepare(
      `INSERT INTO credito_conductor_ciudad (zona_id, limite, actualizado_por, actualizado_en)
       VALUES (?1, ?2, ?3, datetime('now'))
       ON CONFLICT (zona_id) DO UPDATE SET limite = ?2, actualizado_por = ?3, actualizado_en = datetime('now')`,
    )
    .bind(p.zonaId, p.limite, p.autorId)
    .run();
}
