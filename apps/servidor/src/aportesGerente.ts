import { nuevoId } from './cripto';
import type { Env } from './env';
import { ErrorDatos } from './validar';

/**
 * C-APORTES-GERENTE (8 dic 2026, orden de Richard) — todos los países. «Los Gerentes de Zona nuevos
 * aportan dinero para la publicidad de su zona… necesito llevar la contabilidad en el superadmin».
 *
 * Es lo CONTRARIO de la Caja del Gerente (lo que Divoox le manda al Gerente): aquí el Gerente le da
 * dinero a Divoox para la campaña de lanzamiento de su zona. Por Gerente y por ciudad:
 *
 * - La META con sus cuotas (monto, cada cuántos días y desde cuándo). Va atrasado cuando lo comprometido
 *   hasta hoy pasa de lo aportado. Una ciudad nueva (Maracaibo) es una fila más: sin tocar código.
 * - Cada APORTE en dólares, con su medio (USDT, bolívares…), lo que pagó en su moneda y la referencia, y
 *   la CAPTURA OBLIGATORIA (regla de Richard: solo vale lo que está en el sistema con su captura). Un
 *   aporte sin ciudad se reparte entre las ciudades del Gerente según su meta.
 * - Lo GASTADO contra el aporte (publicidad, videos, operación), también con su captura, más los
 *   regalos de campaña de su zona que ya se entregaron (se cuentan solos desde `campana_regalos_dados`).
 * - «QUIÉN PAGA QUÉ» del contrato, editable, con su estado.
 * - Nada se borra: un aporte o un gasto se ANULA con motivo. Todo cambio va a `auditoria_admin`.
 * - El Gerente ve en su panel solo lo suyo: meta, aportado, lo que falta y en qué se usó.
 */

export const MEDIOS_APORTE = [
  'usdt',
  'efectivo_usd',
  'zelle',
  'transferencia',
  'bolivares',
  'otro',
] as const;
export type MedioAporte = (typeof MEDIOS_APORTE)[number];
export const CONCEPTOS_GASTO = ['publicidad', 'videos', 'operacion', 'otro'] as const;
export type ConceptoGasto = (typeof CONCEPTOS_GASTO)[number];
export const PAGA = ['gerente', 'aporte', 'divoox', 'no_dice'] as const;
export type Paga = (typeof PAGA)[number];
export const ESTADOS_QUIEN_PAGA = [
  'pagado',
  'pendiente',
  'a_cargo_divoox',
  'a_cargo_gerente',
] as const;
export type EstadoQuienPaga = (typeof ESTADOS_QUIEN_PAGA)[number];

/** Las capturas viven en una carpeta privada del almacén; solo se aceptan claves de aquí. */
export const PREFIJO_CAPTURA_APORTE = 'aportes-gerente/';
/** Si la ciudad no tiene zona, el «hoy» de las cuotas se mide en esta hora (Venezuela, el primero). */
export const ZONA_HORARIA_APORTES = 'America/Caracas';
/** Tope de un aporte o gasto (centavos): 1 millón de dólares. Evita un cero de más. */
export const APORTE_MAXIMO = 100_000_000;

/**
 * La lista «Quién paga qué» del contrato de Gerente de Zona (el que firmó José Martínez el 7 dic 2026 para
 * Valencia y Maracay), cláusula por cláusula. Lo que el contrato no dice queda como «no_dice»: no se
 * inventa. El equipo la carga con un toque para un Gerente nuevo y después la edita en el panel.
 */
export const PLANTILLA_QUIEN_PAGA: readonly {
  concepto: string;
  detalle: string;
  clausula: string;
  paga: Paga;
  estado: EstadoQuienPaga;
}[] = [
  {
    concepto: 'Aporte a la campaña de lanzamiento',
    detalle:
      '1.000 USD por semana por cada ciudad, hasta un total estimado de 5.000 USD o más por ciudad, según la marcha de la campaña. El monto final se acuerda por escrito cada semana.',
    clausula: '2',
    paga: 'gerente',
    estado: 'pendiente',
  },
  {
    concepto: 'Publicidad del lanzamiento',
    detalle: 'Sale del aporte del Gerente. Divoox la lleva en las dos ciudades al mismo tiempo.',
    clausula: '2 y 4',
    paga: 'aporte',
    estado: 'pendiente',
  },
  {
    concepto: 'Regalo de bienvenida de 5 USD en saldo',
    detalle:
      'Sale del aporte. En cada ciudad por separado: los primeros 200 clientes, las primeras 500 motos y los primeros 500 autos y camionetas aprobados. Una sola vez por persona y por vehículo.',
    clausula: '3',
    paga: 'aporte',
    estado: 'pendiente',
  },
  {
    concepto: 'Gastos de operación de la campaña',
    detalle:
      'Salen del aporte: servidores, bases de datos, mantenimiento de las apps, operaciones, marketing y gastos varios.',
    clausula: '2 y 7',
    paga: 'aporte',
    estado: 'pendiente',
  },
  {
    concepto: 'Videos de la campaña',
    detalle: 'Divoox los hace y los publica. El contrato no dice si su costo sale del aporte.',
    clausula: '4',
    paga: 'no_dice',
    estado: 'a_cargo_divoox',
  },
  {
    concepto: 'Ropa, gorras, uniformes y demás artículos de la marca',
    detalle:
      'No forman parte del aporte. Los compra y los produce el Gerente con su propio dinero, que no pasa por Divoox.',
    clausula: '2',
    paga: 'gerente',
    estado: 'a_cargo_gerente',
  },
  {
    concepto: 'Soporte, plataforma y apps',
    detalle:
      'Divoox da el soporte a clientes, conductores y comercios y mantiene la plataforma y las apps funcionando.',
    clausula: '4',
    paga: 'divoox',
    estado: 'a_cargo_divoox',
  },
  {
    concepto: 'Panel de control del Gerente',
    detalle: 'Divoox le da su panel para ver su equipo, sus ventas y sus ganancias.',
    clausula: '4',
    paga: 'divoox',
    estado: 'a_cargo_divoox',
  },
  {
    concepto: 'Ganancias del Gerente',
    detalle:
      'Divoox le paga cada semana el 20 % del saldo vendido en su zona y el 15 % de las comisiones que Divoox cobra a los conductores de su equipo.',
    clausula: '5',
    paga: 'divoox',
    estado: 'a_cargo_divoox',
  },
  {
    concepto: 'Reporte semanal del uso del aporte',
    detalle:
      'Divoox le entrega cada semana, separado por ciudad, cuánto se invirtió en publicidad, en regalos y en operación, y lo que queda.',
    clausula: '7',
    paga: 'divoox',
    estado: 'a_cargo_divoox',
  },
  {
    concepto: 'Fondo para pagar los retiros de los conductores',
    detalle: 'No está en el contrato.',
    clausula: '',
    paga: 'no_dice',
    estado: 'pendiente',
  },
  {
    concepto: 'Publicidad después del lanzamiento',
    detalle: 'No está en el contrato.',
    clausula: '',
    paga: 'no_dice',
    estado: 'pendiente',
  },
];

// ───────────────────────────── Fechas ─────────────────────────────

/** «AAAA-MM-DD» de hoy en esa zona horaria. */
export function hoyEn(zonaHoraria: string, ahora = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: zonaHoraria,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(ahora);
  } catch {
    return ahora.toISOString().slice(0, 10);
  }
}

const diasEntre = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

const masDias = (dia: string, n: number) => {
  const x = new Date(`${dia}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

export type Cuota = { fecha: string; acumulado: number };

/**
 * Las fechas comprometidas de una meta: una cuota cada `cadaDias` desde `desde`, hasta llegar a la meta
 * (la última puede ser menor). Sin cuota (0) la meta entera vence el primer día.
 */
export function cuotasDe(m: {
  meta: number;
  cuota: number;
  cadaDias: number;
  desde: string;
}): Cuota[] {
  const cuota = m.cuota > 0 ? Math.min(m.cuota, m.meta) : m.meta;
  const fechas: Cuota[] = [];
  let acumulado = 0;
  for (let i = 0; acumulado < m.meta && i < 400; i++) {
    acumulado = Math.min(m.meta, acumulado + cuota);
    fechas.push({ fecha: masDias(m.desde, i * Math.max(1, m.cadaDias)), acumulado });
  }
  return fechas;
}

/** Lo comprometido hasta `hoy` (inclusive) y la próxima fecha que falta. */
export function comprometidoA(cuotas: readonly Cuota[], hoy: string) {
  let comprometido = 0;
  let proxima: Cuota | null = null;
  for (const c of cuotas) {
    if (diasEntre(c.fecha, hoy) >= 0) comprometido = c.acumulado;
    else if (!proxima) proxima = c;
  }
  return { comprometido, proxima };
}

/**
 * Reparte `total` entre las ciudades en proporción a su meta, en centavos enteros: la diferencia del
 * redondeo va a la última, así la suma siempre da exacto.
 */
export function repartirPorMeta(total: number, metas: readonly number[]): number[] {
  const suma = metas.reduce((a, b) => a + b, 0);
  if (!metas.length) return [];
  if (suma <= 0) return metas.map((_, i) => (i === metas.length - 1 ? total : 0));
  const partes = metas.map((m) => Math.floor((total * m) / suma));
  const resto = total - partes.reduce((a, b) => a + b, 0);
  partes[partes.length - 1] = (partes[partes.length - 1] ?? 0) + resto;
  return partes;
}

// ───────────────────────────── Lecturas ─────────────────────────────

type FilaMeta = {
  id: string;
  gerente_id: string;
  ciudad: string;
  zona_id: string | null;
  meta: number;
  cuota: number;
  cada_dias: number;
  desde: string;
  nota: string;
  activa: number;
  zona_horaria: string | null;
  zona_nombre: string | null;
};

type FilaAporte = {
  id: string;
  gerente_id: string;
  meta_id: string | null;
  fecha: string;
  monto: number;
  medio: MedioAporte;
  monto_original: string;
  referencia: string;
  captura: string;
  nota: string;
  anotado_por: string;
  anotado_por_nombre: string | null;
  anotado_en: string;
  anulado_en: string | null;
  anulado_por_nombre: string | null;
  motivo_anulado: string | null;
};

type FilaGasto = {
  id: string;
  gerente_id: string;
  meta_id: string | null;
  fecha: string;
  concepto: ConceptoGasto;
  descripcion: string;
  monto: number;
  captura: string;
  anotado_por: string;
  anotado_por_nombre: string | null;
  anotado_en: string;
  anulado_en: string | null;
  anulado_por_nombre: string | null;
  motivo_anulado: string | null;
};

type FilaQuienPaga = {
  id: string;
  orden: number;
  concepto: string;
  detalle: string;
  clausula: string;
  paga: Paga;
  estado: EstadoQuienPaga;
  actualizado_por_nombre: string | null;
  actualizado_en: string;
};

async function metasDe(db: D1Database, gerenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.gerente_id, m.ciudad, m.zona_id, m.meta, m.cuota, m.cada_dias, m.desde, m.nota, m.activa,
              z.zona_horaria, z.nombre AS zona_nombre
         FROM aportes_gerente_metas m LEFT JOIN zonas z ON z.id = m.zona_id
        WHERE m.gerente_id = ? AND m.activa = 1 ORDER BY m.creado_en, m.rowid`,
    )
    .bind(gerenteId)
    .all<FilaMeta>();
  return results;
}

const NOMBRE_SQL = (col: string) => `(SELECT u.nombre FROM usuarios u WHERE u.id = ${col})`;

async function aportesDe(db: D1Database, gerenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT a.*, ${NOMBRE_SQL('a.anotado_por')} AS anotado_por_nombre, ${NOMBRE_SQL('a.anulado_por')} AS anulado_por_nombre
         FROM aportes_gerente a WHERE a.gerente_id = ? ORDER BY a.fecha DESC, a.anotado_en DESC LIMIT 500`,
    )
    .bind(gerenteId)
    .all<FilaAporte>();
  return results;
}

async function gastosDe(db: D1Database, gerenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT g.*, ${NOMBRE_SQL('g.anotado_por')} AS anotado_por_nombre, ${NOMBRE_SQL('g.anulado_por')} AS anulado_por_nombre
         FROM aportes_gerente_gastos g WHERE g.gerente_id = ? ORDER BY g.fecha DESC, g.anotado_en DESC LIMIT 500`,
    )
    .bind(gerenteId)
    .all<FilaGasto>();
  return results;
}

/** Lo que ya se entregó en regalos de campaña en esa zona (lo paga el aporte, cláusula 3). */
async function regalosDeZona(db: D1Database, zonaId: string) {
  const f = await db
    .prepare(
      'SELECT COALESCE(SUM(monto), 0) AS total, COUNT(*) AS n FROM campana_regalos_dados WHERE zona_id = ?',
    )
    .bind(zonaId)
    .first<{ total: number; n: number }>();
  return { total: Number(f?.total ?? 0), personas: Number(f?.n ?? 0) };
}

export type ResumenCiudad = {
  id: string;
  ciudad: string;
  zonaId: string | null;
  zonaNombre: string | null;
  meta: number;
  cuota: number;
  cadaDias: number;
  desde: string;
  nota: string;
  aportado: number;
  falta: number;
  comprometidoHoy: number;
  atrasado: number;
  proxima: Cuota | null;
  cuotas: (Cuota & { cubierta: boolean; vencida: boolean })[];
  gastado: number;
  regalos: number;
  regalosPersonas: number;
  usado: number;
  disponible: number;
};

export type ResumenAportes = {
  hoy: string;
  ciudades: ResumenCiudad[];
  total: {
    meta: number;
    aportado: number;
    falta: number;
    atrasado: number;
    usado: number;
    disponible: number;
  };
};

/** El resumen por ciudad y el total de un Gerente. Solo lee. */
export async function resumenAportes(
  db: D1Database,
  gerenteId: string,
  ahora = new Date(),
  datos?: { aportes: FilaAporte[]; gastos: FilaGasto[] },
): Promise<ResumenAportes> {
  const metas = await metasDe(db, gerenteId);
  const aportes = (datos?.aportes ?? (await aportesDe(db, gerenteId))).filter((a) => !a.anulado_en);
  const gastos = (datos?.gastos ?? (await gastosDe(db, gerenteId))).filter((g) => !g.anulado_en);
  // Por id de meta (Map: nada de índices sueltos). Lo que no dice ciudad se reparte según la meta.
  const montosMeta = metas.map((m) => Number(m.meta));
  const sumar = (filas: readonly { meta_id: string | null; monto: number }[]) => {
    const total = new Map<string, number>(metas.map((m) => [m.id, 0]));
    let sinCiudad = 0;
    for (const f of filas) {
      const previo = f.meta_id ? total.get(f.meta_id) : undefined;
      if (f.meta_id && previo !== undefined) total.set(f.meta_id, previo + Number(f.monto));
      else sinCiudad += Number(f.monto);
    }
    const reparto = repartirPorMeta(sinCiudad, montosMeta);
    metas.forEach((m, i) => total.set(m.id, (total.get(m.id) ?? 0) + (reparto.at(i) ?? 0)));
    return total;
  };
  const aportado = sumar(aportes);
  const gastado = sumar(gastos);
  const ciudades: ResumenCiudad[] = [];
  for (const m of metas) {
    const hoy = hoyEn(m.zona_horaria ?? ZONA_HORARIA_APORTES, ahora);
    const base = {
      meta: Number(m.meta),
      cuota: Number(m.cuota),
      cadaDias: Number(m.cada_dias),
      desde: m.desde,
    };
    const cuotas = cuotasDe(base);
    const { comprometido, proxima } = comprometidoA(cuotas, hoy);
    const ap = aportado.get(m.id) ?? 0;
    const reg = m.zona_id ? await regalosDeZona(db, m.zona_id) : { total: 0, personas: 0 };
    const usado = (gastado.get(m.id) ?? 0) + reg.total;
    ciudades.push({
      id: m.id,
      ciudad: m.ciudad,
      zonaId: m.zona_id,
      zonaNombre: m.zona_nombre,
      ...base,
      nota: m.nota,
      aportado: ap,
      falta: Math.max(0, base.meta - ap),
      comprometidoHoy: comprometido,
      atrasado: Math.max(0, comprometido - ap),
      proxima: ap >= base.meta ? null : proxima,
      cuotas: cuotas.map((c) => ({
        ...c,
        cubierta: ap >= c.acumulado,
        vencida: diasEntre(c.fecha, hoy) >= 0,
      })),
      gastado: gastado.get(m.id) ?? 0,
      regalos: reg.total,
      regalosPersonas: reg.personas,
      usado,
      disponible: ap - usado,
    });
  }
  const suma = (valor: (c: ResumenCiudad) => number) => ciudades.reduce((a, c) => a + valor(c), 0);
  return {
    hoy: hoyEn(metas[0]?.zona_horaria ?? ZONA_HORARIA_APORTES, ahora),
    ciudades,
    total: {
      meta: suma((c) => c.meta),
      aportado: suma((c) => c.aportado),
      falta: suma((c) => c.falta),
      atrasado: suma((c) => c.atrasado),
      usado: suma((c) => c.usado),
      disponible: suma((c) => c.disponible),
    },
  };
}

const aAporte = (a: FilaAporte) => ({
  id: a.id,
  metaId: a.meta_id,
  fecha: a.fecha,
  monto: Number(a.monto),
  medio: a.medio,
  montoOriginal: a.monto_original,
  referencia: a.referencia,
  nota: a.nota,
  anotadoPor: a.anotado_por_nombre || a.anotado_por,
  anotadoEn: a.anotado_en,
  anulado: a.anulado_en
    ? { en: a.anulado_en, por: a.anulado_por_nombre ?? '', motivo: a.motivo_anulado ?? '' }
    : null,
});

const aGasto = (g: FilaGasto) => ({
  id: g.id,
  metaId: g.meta_id,
  fecha: g.fecha,
  concepto: g.concepto,
  descripcion: g.descripcion,
  monto: Number(g.monto),
  anotadoPor: g.anotado_por_nombre || g.anotado_por,
  anotadoEn: g.anotado_en,
  anulado: g.anulado_en
    ? { en: g.anulado_en, por: g.anulado_por_nombre ?? '', motivo: g.motivo_anulado ?? '' }
    : null,
});

async function quienPagaDe(db: D1Database, gerenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT q.id, q.orden, q.concepto, q.detalle, q.clausula, q.paga, q.estado, q.actualizado_en,
              ${NOMBRE_SQL('q.actualizado_por')} AS actualizado_por_nombre
         FROM aportes_gerente_quien_paga q WHERE q.gerente_id = ? ORDER BY q.orden, q.rowid`,
    )
    .bind(gerenteId)
    .all<FilaQuienPaga>();
  return results.map((q) => ({
    id: q.id,
    orden: Number(q.orden),
    concepto: q.concepto,
    detalle: q.detalle,
    clausula: q.clausula,
    paga: q.paga,
    estado: q.estado,
    actualizadoPor: q.actualizado_por_nombre ?? '',
    actualizadoEn: q.actualizado_en,
  }));
}

type FilaGerente = {
  usuario_id: string;
  nombre: string;
  zona_id: string | null;
  zona: string | null;
};

/** Los Gerentes de Zona activos (para elegir a quién se le abre una meta). */
async function gerentesActivos(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT g.usuario_id, u.nombre AS nombre,
              g.zona_id, z.nombre AS zona
         FROM gerentes_zona g JOIN usuarios u ON u.id = g.usuario_id LEFT JOIN zonas z ON z.id = g.zona_id
        WHERE g.fin_en IS NULL ORDER BY nombre LIMIT 300`,
    )
    .all<FilaGerente>();
  return results;
}

async function nombreDe(db: D1Database, usuarioId: string) {
  const f = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ nombre: string }>();
  return f?.nombre ?? null;
}

/** La lista de la sección: los Gerentes con meta (con su total) y los demás Gerentes activos. */
export async function listaAportes(db: D1Database, ahora = new Date()) {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT gerente_id FROM aportes_gerente_metas WHERE activa = 1
       UNION SELECT DISTINCT gerente_id FROM aportes_gerente`,
    )
    .all<{ gerente_id: string }>();
  const conMeta = [];
  for (const r of results) {
    const resumen = await resumenAportes(db, r.gerente_id, ahora);
    conMeta.push({
      gerenteId: r.gerente_id,
      nombre: (await nombreDe(db, r.gerente_id)) ?? r.gerente_id,
      ciudades: resumen.ciudades.map((c) => c.ciudad),
      total: resumen.total,
    });
  }
  const ids = new Set(conMeta.map((g) => g.gerenteId));
  const activos = (await gerentesActivos(db)).filter((g) => !ids.has(g.usuario_id));
  return {
    gerentes: conMeta.sort((a, b) => a.nombre.localeCompare(b.nombre)),
    sinMeta: activos.map((g) => ({
      gerenteId: g.usuario_id,
      nombre: g.nombre,
      zonaId: g.zona_id,
      zona: g.zona,
    })),
  };
}

/** Todo lo de un Gerente para el superadmin. */
export async function fichaAportes(db: D1Database, gerenteId: string, ahora = new Date()) {
  const nombre = await nombreDe(db, gerenteId);
  if (nombre === null) throw new ErrorDatos('No encontramos ese Gerente de Zona.', undefined, 404);
  const [aportes, gastos, quienPaga] = await Promise.all([
    aportesDe(db, gerenteId),
    gastosDe(db, gerenteId),
    quienPagaDe(db, gerenteId),
  ]);
  return {
    gerenteId,
    nombre,
    resumen: await resumenAportes(db, gerenteId, ahora, { aportes, gastos }),
    aportes: aportes.map(aAporte),
    gastos: gastos.map(aGasto),
    quienPaga,
  };
}

export type FichaAportes = Awaited<ReturnType<typeof fichaAportes>>;

/**
 * Lo que ve el propio Gerente en su panel: SOLO lo suyo (meta, aportado, lo que falta, en qué se usó y
 * sus aportes). Sin capturas de otros, sin notas del equipo ni quién anotó. Null si no tiene meta.
 */
export async function aportesDelGerente(db: D1Database, usuarioId: string, ahora = new Date()) {
  const metas = await metasDe(db, usuarioId);
  if (!metas.length) return null;
  const [aportes, gastos] = await Promise.all([aportesDe(db, usuarioId), gastosDe(db, usuarioId)]);
  const resumen = await resumenAportes(db, usuarioId, ahora, { aportes, gastos });
  return {
    resumen: {
      ...resumen,
      ciudades: resumen.ciudades.map((c) => ({ ...c, nota: '' })),
    },
    aportes: aportes
      .filter((a) => !a.anulado_en)
      .map((a) => ({
        id: a.id,
        metaId: a.meta_id,
        fecha: a.fecha,
        monto: Number(a.monto),
        medio: a.medio,
        montoOriginal: a.monto_original,
      })),
    gastos: gastos
      .filter((g) => !g.anulado_en)
      .map((g) => ({
        id: g.id,
        metaId: g.meta_id,
        fecha: g.fecha,
        concepto: g.concepto,
        descripcion: g.descripcion,
        monto: Number(g.monto),
      })),
  };
}

// ───────────────────────────── Cambios ─────────────────────────────

function auditar(
  db: D1Database,
  actorId: string,
  accion: string,
  objeto: string,
  antes: unknown,
  despues: unknown,
) {
  return db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      actorId,
      accion,
      objeto,
      antes === null ? null : JSON.stringify(antes),
      JSON.stringify(despues),
    );
}

async function exigirGerente(db: D1Database, gerenteId: string) {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM gerentes_zona WHERE usuario_id = ?
       UNION SELECT 1 FROM aportes_gerente_metas WHERE gerente_id = ? LIMIT 1`,
    )
    .bind(gerenteId, gerenteId)
    .first<{ si: number }>();
  if (!f) throw new ErrorDatos('Esa persona no es Gerente de Zona.', 'gerenteId', 404);
}

async function metaDelGerente(
  db: D1Database,
  gerenteId: string,
  metaId: string | null | undefined,
) {
  if (!metaId) return null;
  const f = await db
    .prepare('SELECT id FROM aportes_gerente_metas WHERE id = ? AND gerente_id = ? AND activa = 1')
    .bind(metaId, gerenteId)
    .first<{ id: string }>();
  if (!f) throw new ErrorDatos('Esa ciudad no es de este Gerente.', 'metaId', 422);
  return f.id;
}

export type DatosMeta = {
  id?: string;
  gerenteId: string;
  ciudad: string;
  zonaId?: string | null;
  meta: number;
  cuota: number;
  cadaDias: number;
  desde: string;
  nota?: string;
};

/** Abre o cambia la meta de una ciudad. Una ciudad nueva es una fila más (sin tocar código). */
export async function guardarMeta(db: D1Database, actorId: string, d: DatosMeta) {
  await exigirGerente(db, d.gerenteId);
  if (d.cuota > d.meta)
    throw new ErrorDatos('La cuota no puede ser mayor que la meta.', 'cuota', 422);
  if (d.zonaId) {
    const z = await db.prepare('SELECT 1 AS si FROM zonas WHERE id = ?').bind(d.zonaId).first();
    if (!z) throw new ErrorDatos('Esa zona no existe.', 'zonaId', 422);
  }
  const ciudad = d.ciudad.trim();
  const igual = await db
    .prepare(
      'SELECT id FROM aportes_gerente_metas WHERE gerente_id = ? AND ciudad = ? COLLATE NOCASE AND id <> ?',
    )
    .bind(d.gerenteId, ciudad, d.id ?? '')
    .first<{ id: string }>();
  if (igual) throw new ErrorDatos('Este Gerente ya tiene una meta en esa ciudad.', 'ciudad', 409);
  if (d.id) {
    const antes = await db
      .prepare('SELECT * FROM aportes_gerente_metas WHERE id = ? AND gerente_id = ?')
      .bind(d.id, d.gerenteId)
      .first();
    if (!antes) throw new ErrorDatos('No encontramos esa meta.', undefined, 404);
    await db.batch([
      db
        .prepare(
          `UPDATE aportes_gerente_metas SET ciudad = ?, zona_id = ?, meta = ?, cuota = ?, cada_dias = ?, desde = ?,
                  nota = ?, activa = 1, actualizado_por = ?, actualizado_en = datetime('now') WHERE id = ?`,
        )
        .bind(
          ciudad,
          d.zonaId ?? null,
          d.meta,
          d.cuota,
          d.cadaDias,
          d.desde,
          d.nota ?? '',
          actorId,
          d.id,
        ),
      auditar(db, actorId, 'aportes_gerente_meta', d.id, antes, { ...d, ciudad }),
    ]);
    return d.id;
  }
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO aportes_gerente_metas (id, gerente_id, ciudad, zona_id, meta, cuota, cada_dias, desde, nota, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        d.gerenteId,
        ciudad,
        d.zonaId ?? null,
        d.meta,
        d.cuota,
        d.cadaDias,
        d.desde,
        d.nota ?? '',
        actorId,
      ),
    auditar(db, actorId, 'aportes_gerente_meta', id, null, { ...d, ciudad }),
  ]);
  return id;
}

/** Una captura vale solo si es de la carpeta de aportes y está de verdad en el almacén. */
async function exigirCaptura(env: Env, captura: string) {
  const clave = captura.startsWith('foto:') ? captura.slice('foto:'.length) : captura;
  if (!clave.startsWith(PREFIJO_CAPTURA_APORTE) || clave.includes('..'))
    throw new ErrorDatos('Sube la captura del pago.', 'captura', 422);
  if (!env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const ya = await env.BUCKET.head(clave);
  if (!ya) throw new ErrorDatos('La captura no llegó. Súbela otra vez.', 'captura', 422);
  return clave;
}

async function capturaSinUsar(db: D1Database, clave: string) {
  const usada = await db
    .prepare(
      'SELECT 1 AS si FROM aportes_gerente WHERE captura = ? UNION SELECT 1 FROM aportes_gerente_gastos WHERE captura = ? LIMIT 1',
    )
    .bind(clave, clave)
    .first();
  if (usada) throw new ErrorDatos('Esa captura ya está anotada.', 'captura', 409);
}

export type DatosAporte = {
  gerenteId: string;
  metaId?: string | null;
  fecha: string;
  monto: number;
  medio: MedioAporte;
  montoOriginal?: string;
  referencia?: string;
  captura: string;
  nota?: string;
};

/** Anota un aporte. Sin captura no se anota (regla de Richard). Queda en la auditoría. */
export async function anotarAporte(env: Env, db: D1Database, actorId: string, d: DatosAporte) {
  await exigirGerente(db, d.gerenteId);
  const metaId = await metaDelGerente(db, d.gerenteId, d.metaId);
  if (!metaId) {
    const n = await db
      .prepare(
        'SELECT COUNT(*) AS n FROM aportes_gerente_metas WHERE gerente_id = ? AND activa = 1',
      )
      .bind(d.gerenteId)
      .first<{ n: number }>();
    if (!Number(n?.n))
      throw new ErrorDatos('Primero abre la meta de una ciudad para este Gerente.', 'metaId', 422);
  }
  const captura = await exigirCaptura(env, d.captura);
  await capturaSinUsar(db, captura);
  const id = nuevoId();
  const fila = {
    gerenteId: d.gerenteId,
    metaId,
    fecha: d.fecha,
    monto: d.monto,
    medio: d.medio,
    montoOriginal: d.montoOriginal ?? '',
    referencia: d.referencia ?? '',
    captura,
    nota: d.nota ?? '',
  };
  await db.batch([
    db
      .prepare(
        `INSERT INTO aportes_gerente (id, gerente_id, meta_id, fecha, monto, medio, monto_original, referencia, captura, nota, anotado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        fila.gerenteId,
        metaId,
        fila.fecha,
        fila.monto,
        fila.medio,
        fila.montoOriginal,
        fila.referencia,
        captura,
        fila.nota,
        actorId,
      ),
    auditar(db, actorId, 'aportes_gerente_anotar', id, null, fila),
  ]);
  return id;
}

export type DatosGasto = {
  gerenteId: string;
  metaId?: string | null;
  fecha: string;
  concepto: ConceptoGasto;
  descripcion: string;
  monto: number;
  captura: string;
};

/** Anota un gasto contra el aporte (publicidad, videos, operación), también con su captura. */
export async function anotarGasto(env: Env, db: D1Database, actorId: string, d: DatosGasto) {
  await exigirGerente(db, d.gerenteId);
  const metaId = await metaDelGerente(db, d.gerenteId, d.metaId);
  const captura = await exigirCaptura(env, d.captura);
  await capturaSinUsar(db, captura);
  const id = nuevoId();
  const fila = { ...d, metaId, captura };
  await db.batch([
    db
      .prepare(
        `INSERT INTO aportes_gerente_gastos (id, gerente_id, meta_id, fecha, concepto, descripcion, monto, captura, anotado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, d.gerenteId, metaId, d.fecha, d.concepto, d.descripcion, d.monto, captura, actorId),
    auditar(db, actorId, 'aportes_gerente_gasto', id, null, fila),
  ]);
  return id;
}

/** Anula (no borra) un aporte o un gasto, con su motivo. Una sola vez. */
export async function anular(
  db: D1Database,
  actorId: string,
  tipo: 'aporte' | 'gasto',
  id: string,
  motivo: string,
) {
  const tabla = tipo === 'aporte' ? 'aportes_gerente' : 'aportes_gerente_gastos';
  const antes = await db
    .prepare(`SELECT gerente_id, anulado_en FROM ${tabla} WHERE id = ?`)
    .bind(id)
    .first<{ gerente_id: string; anulado_en: string | null }>();
  if (!antes) throw new ErrorDatos('No encontramos esa anotación.', undefined, 404);
  if (antes.anulado_en) throw new ErrorDatos('Esa anotación ya está anulada.', undefined, 409);
  const [r] = await db.batch([
    db
      .prepare(
        `UPDATE ${tabla} SET anulado_en = datetime('now'), anulado_por = ?, motivo_anulado = ? WHERE id = ? AND anulado_en IS NULL`,
      )
      .bind(actorId, motivo, id),
    auditar(db, actorId, `aportes_gerente_anular_${tipo}`, id, antes, { motivo }),
  ]);
  if (!r?.meta.changes) throw new ErrorDatos('Esa anotación ya está anulada.', undefined, 409);
  return antes.gerente_id;
}

/** La clave de la captura de un aporte o gasto (para mostrarla). */
export async function capturaDeAnotacion(db: D1Database, tipo: 'aporte' | 'gasto', id: string) {
  const tabla = tipo === 'aporte' ? 'aportes_gerente' : 'aportes_gerente_gastos';
  const f = await db
    .prepare(`SELECT captura FROM ${tabla} WHERE id = ?`)
    .bind(id)
    .first<{ captura: string }>();
  return f?.captura ?? null;
}

export type DatosQuienPaga = {
  id?: string;
  gerenteId: string;
  orden?: number;
  concepto: string;
  detalle?: string;
  clausula?: string;
  paga: Paga;
  estado: EstadoQuienPaga;
};

/** Agrega o cambia una fila de «Quién paga qué». */
export async function guardarQuienPaga(db: D1Database, actorId: string, d: DatosQuienPaga) {
  await exigirGerente(db, d.gerenteId);
  if (d.id) {
    const antes = await db
      .prepare('SELECT * FROM aportes_gerente_quien_paga WHERE id = ? AND gerente_id = ?')
      .bind(d.id, d.gerenteId)
      .first<{ orden: number }>();
    if (!antes) throw new ErrorDatos('No encontramos esa fila.', undefined, 404);
    await db.batch([
      db
        .prepare(
          `UPDATE aportes_gerente_quien_paga SET orden = ?, concepto = ?, detalle = ?, clausula = ?, paga = ?, estado = ?,
                  actualizado_por = ?, actualizado_en = datetime('now') WHERE id = ?`,
        )
        .bind(
          d.orden ?? Number(antes.orden),
          d.concepto,
          d.detalle ?? '',
          d.clausula ?? '',
          d.paga,
          d.estado,
          actorId,
          d.id,
        ),
      auditar(db, actorId, 'aportes_gerente_quien_paga', d.id, antes, d),
    ]);
    return d.id;
  }
  const ultimo = await db
    .prepare(
      'SELECT COALESCE(MAX(orden), 0) AS n FROM aportes_gerente_quien_paga WHERE gerente_id = ?',
    )
    .bind(d.gerenteId)
    .first<{ n: number }>();
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO aportes_gerente_quien_paga (id, gerente_id, orden, concepto, detalle, clausula, paga, estado, actualizado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        d.gerenteId,
        d.orden ?? Number(ultimo?.n ?? 0) + 1,
        d.concepto,
        d.detalle ?? '',
        d.clausula ?? '',
        d.paga,
        d.estado,
        actorId,
      ),
    auditar(db, actorId, 'aportes_gerente_quien_paga', id, null, d),
  ]);
  return id;
}

/** Quita una fila de «Quién paga qué» (la lista es del equipo; queda en la auditoría). */
export async function quitarQuienPaga(
  db: D1Database,
  actorId: string,
  gerenteId: string,
  id: string,
) {
  const antes = await db
    .prepare('SELECT * FROM aportes_gerente_quien_paga WHERE id = ? AND gerente_id = ?')
    .bind(id, gerenteId)
    .first();
  if (!antes) throw new ErrorDatos('No encontramos esa fila.', undefined, 404);
  await db.batch([
    db.prepare('DELETE FROM aportes_gerente_quien_paga WHERE id = ?').bind(id),
    auditar(db, actorId, 'aportes_gerente_quien_paga_quitar', id, antes, null),
  ]);
}

/** Carga la lista del contrato para un Gerente que todavía no tiene ninguna. */
export async function cargarPlantilla(db: D1Database, actorId: string, gerenteId: string) {
  await exigirGerente(db, gerenteId);
  const ya = await db
    .prepare('SELECT COUNT(*) AS n FROM aportes_gerente_quien_paga WHERE gerente_id = ?')
    .bind(gerenteId)
    .first<{ n: number }>();
  if (Number(ya?.n ?? 0) > 0)
    throw new ErrorDatos('Este Gerente ya tiene su lista de quién paga qué.', undefined, 409);
  await db.batch([
    ...PLANTILLA_QUIEN_PAGA.map((q, i) =>
      db
        .prepare(
          `INSERT INTO aportes_gerente_quien_paga (id, gerente_id, orden, concepto, detalle, clausula, paga, estado, actualizado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          nuevoId(),
          gerenteId,
          i + 1,
          q.concepto,
          q.detalle,
          q.clausula,
          q.paga,
          q.estado,
          actorId,
        ),
    ),
    auditar(db, actorId, 'aportes_gerente_quien_paga_plantilla', gerenteId, null, {
      filas: PLANTILLA_QUIEN_PAGA.length,
    }),
  ]);
}
