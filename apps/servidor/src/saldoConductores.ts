import { montoRegaloConTraslado } from './regaloConductorVence';
import { recordarPorBase } from './recordarPorBase';
import { sqlEnFlota } from './flotaRegimen';
import {
  type BonoBienvenida,
  type ClaseCarga,
  esClaseCarga,
  etiquetaMotivoRecibo,
  formatearMonto,
} from '@tumbite/compartido';
import {
  deudaFiado,
  reciboDe,
  sentenciaFiadoDeCarga,
  sentenciaRecibo,
  sqlDeudaFiado,
} from './saldoFiadoSql';
import type { Env } from './env';
import { avisarSaldoRecargado } from './avisoSaldo';
import { nuevoId, sha256 } from './cripto';
import { loteClienteIntacto, sentenciasPasarBonoCliente } from './saldoLotes';
import { ErrorDatos } from './validar';
import { sqlGanancias } from './retirable';
import { paisDeZona } from './internacional/paises';
import { saldoLibro, escribirEnLibro } from './internacional/libro';
import { zonaRealSql } from './cuentaPais';
import { type CorteBono, bonoCerradoPara, corteBono, motivoFinBono } from './finBono';

/**
 * C-SALDO-CONDUCTOR (17 nov 2026, piloto de El Vigía y Tucaní) — todos los países con prepago.
 * El conductor tiene dos billeteras: «saldo» (prepago, de donde sale la comisión de Divoox; bolsillo
 * `prepago` del libro) y «ganancias» (`movimientos`). Aquí viven:
 * - la carga manual de saldo que hace el equipo (regalo de arranque, «pagó por pago móvil»), que pasa
 *   por la doble firma del dinero (control dual, tipo `saldo_conductor`) y por el tope del código;
 * - el saldo de regalo para conductores nuevos por ciudad, con presupuesto (igual que el cupón);
 * - la vista de conductores por ciudad del superadmin.
 * El motor de saldo es el mismo de siempre (libro y recargas): no se duplica nada.
 */
export const TOPES_SALDO = {
  /** Lo más que el equipo carga a mano de una vez (50 USD). */
  cargaMaxima: 5_000,
  /** Lo más que vale el regalo de arranque de un conductor nuevo (10 USD). */
  regaloNuevoMaximo: 1_000,
  /**
   * El presupuesto más alto del regalo de arranque de una ciudad (10.000 USD, el mismo techo que el
   * regalo de bienvenida de los clientes). C-BONO-TOPE-DIARIO (2 dic 2026, Richard: «el saldo que vamos
   * a entregarle a las personas por ahora va a ser ilimitado… vamos a tener un tope diario»): el freno
   * es el tope del día de cada ciudad, no el total.
   */
  presupuestoRegaloNuevoMaximo: 1_000_000,
} as const;

/** C-REGALO-CONDUCTOR-TOPE-VENCE: lo más que puede durar el regalo de arranque sin usarse. */
export const VIGENCIA_REGALO_MAXIMA_DIAS = 365;

/**
 * C-TOPES-SALDO-MONEDA (19 nov 2026 — Perú). Los topes son un freno contra errores, y un freno
 * escrito en centavos de dólar no vale igual en otra moneda: 5.000 céntimos son solo 50 soles. Cada
 * moneda con conductores de prepago lleva los suyos, en SU unidad menor; una moneda sin escribir usa
 * los de dólares (que se quedan cortos, nunca largos).
 */
const TOPES_SALDO_POR_MONEDA = new Map<
  string,
  typeof TOPES_SALDO extends infer T ? { [K in keyof T]: number } : never
>([
  // Soles: carga de hasta 200, regalo de arranque de hasta 40 y presupuesto por ciudad de hasta 40.000.
  [
    'PEN',
    { cargaMaxima: 20_000, regaloNuevoMaximo: 4_000, presupuestoRegaloNuevoMaximo: 4_000_000 },
  ],
]);
export const topesSaldoDe = (moneda: string | null | undefined) =>
  TOPES_SALDO_POR_MONEDA.get((moneda ?? '').toUpperCase()) ?? TOPES_SALDO;

/** País y moneda del saldo de un conductor (los de su ciudad). */
export async function cuentaDeConductor(db: D1Database, conductorId: string) {
  const f = await db
    .prepare(
      // C-SALDO-SIGUE-AL-CONDUCTOR: la zona REAL. La fila de repartidor nace con Miami por defecto del
      // esquema: con COALESCE(r.zona_id, …) un venezolano recién registrado recibía su regalo en el
      // bolsillo de Estados Unidos.
      `SELECT u.id, ${zonaRealSql('r', 'u')} AS zona_id FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.id = ? AND u.rol = 'repartidor'`,
    )
    .bind(conductorId)
    .first<{ id: string; zona_id: string | null }>();
  if (!f) throw new ErrorDatos('No encontramos a ese conductor.', undefined, 404);
  if (!f.zona_id) throw new ErrorDatos('Ese conductor todavía no tiene ciudad.', undefined, 409);
  const { pais, moneda } = await paisDeZona(db, f.zona_id);
  return { zonaId: f.zona_id, pais, moneda };
}

/** El motivo del panel que marca una carga como EL bono de bienvenida del conductor. */
export const MOTIVO_REGALO_ARRANQUE = 'Regalo de arranque';
/**
 * C-BONO-UNA-VEZ: el mismo motivo en cada idioma del panel. En inglés el panel dice «Starter gift»:
 * sin esto, un segundo bono dado desde el panel en inglés se colaba como carga del equipo.
 */
export const MOTIVOS_REGALO_ARRANQUE: readonly string[] = [MOTIVO_REGALO_ARRANQUE, 'Starter gift'];
export function esMotivoRegaloArranque(motivo: string): boolean {
  const m = motivo.trim().toLowerCase();
  return MOTIVOS_REGALO_ARRANQUE.some((x) => x.toLowerCase() === m);
}

/** Una carga al saldo prepago, en un lote: la fila de la carga y su asiento en el libro. */
function sentenciasCarga(
  db: D1Database,
  c: {
    id: string;
    conductorId: string;
    zonaId: string | null;
    pais: string;
    moneda: string;
    monto: number;
    tipo: 'manual' | 'regalo_nuevo' | 'regalo_a_saldo';
    motivo: string;
    comprobante: string;
    autorId: string | null;
    /** C-FIADO-RECIBO: solo en una carga fiada. */
    topeDeuda?: number;
  },
) {
  return [
    db
      .prepare(
        // C-FIADO-RECIBO: con `topeDeuda`, la carga entra SOLO si lo que la persona debe más esta carga
        // no pasa el tope. Es una sola orden: dos fiados a la vez no pueden pasar los dos.
        `INSERT OR IGNORE INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, comprobante, autor_id)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
          WHERE ?11 IS NULL OR ${sqlDeudaFiado('?2', '?5')} + ?6 <= ?11`,
      )
      .bind(
        c.id,
        c.conductorId,
        c.zonaId,
        c.pais,
        c.moneda,
        c.monto,
        c.tipo,
        c.motivo.slice(0, 120),
        c.comprobante.slice(0, 80),
        c.autorId,
        c.topeDeuda ?? null,
      ),
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?, ?, 'prepago', ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM cargas_saldo_conductor WHERE id = ?)`,
    ).bind(
      crypto.randomUUID(),
      c.conductorId,
      c.pais,
      c.moneda,
      c.monto,
      `carga_${c.tipo}`,
      `carga-saldo:${c.id}`,
      c.autorId,
      c.id,
    ),
  ];
}

/** C-FIADO-RECIBO: lo más que una persona puede deber de fiado a la vez (50 USD; en otra moneda, su carga máxima). */
export const fiadoMaximoDe = (moneda: string | null | undefined) =>
  topesSaldoDe(moneda).cargaMaxima;

/** El id de una carga pedida con clave: el mismo pedido dos veces es la MISMA carga. */
export const idCargaConClave = async (conductorId: string, clave: string) =>
  (await sha256(`carga-manual:${conductorId}:${clave}`)).slice(0, 32);

/** Lo que devuelve una carga ya hecha (también cuando el pedido se repite). */
async function cargaHecha(
  db: D1Database,
  id: string,
  conductorId: string,
  cuenta: { pais: string; moneda: string },
  fiado: boolean,
  /** Lo que pide ESTE toque: si no es lo que ya se guardó con esa clave, no se contesta éxito. */
  pedido?: { monto: number; motivo: string },
) {
  if (pedido) {
    const g = await db
      .prepare(
        `SELECT c.monto, c.motivo,
                EXISTS (SELECT 1 FROM fiados_conductor f WHERE f.id = c.id AND f.origen = 'carga') AS fiado
           FROM cargas_saldo_conductor c WHERE c.id = ?`,
      )
      .bind(id)
      .first<{ monto: number; motivo: string; fiado: number }>();
    if (
      g &&
      (Number(g.monto) !== pedido.monto ||
        g.motivo !== pedido.motivo ||
        (Number(g.fiado) === 1) !== fiado)
    )
      throw new ErrorDatos(
        `Esa carga ya se guardó: ${formatearMonto(Number(g.monto), cuenta.moneda, 'es')} por «${g.motivo}». Para hacer otra, cierra este formulario y ábrelo de nuevo.`,
        'clave',
        409,
      );
  }
  return {
    id,
    saldo: await saldoLibro(db, conductorId, 'prepago', cuenta.pais, cuenta.moneda),
    moneda: cuenta.moneda,
    fiado,
    debe: await deudaFiado(db, conductorId, cuenta.moneda),
    recibo: await reciboDe(db, 'carga', id),
  };
}

/**
 * La carga manual del equipo (la ejecuta el control dual: bajo el límite de la persona y del día de
 * una vez; por encima, con la firma de otra persona). Nunca pasa el tope del código.
 * C-FIADO-RECIBO: toda carga deja su recibo en el mismo lote; con `clase: 'fiado'` deja además la
 * deuda. El fiado se decide SOLO por la clase (lista fija), nunca por lo que diga un texto.
 */
export async function cargarSaldoConductor(
  db: D1Database,
  p: {
    conductorId: string;
    monto: number;
    motivo: string;
    comprobante: string;
    autorId: string;
    clase?: ClaseCarga | '';
    nota?: string;
    clave?: string;
  },
) {
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0)
    throw new ErrorDatos('El monto no es válido.', 'monto', 400);
  const clase = esClaseCarga(p.clase) ? p.clase : null;
  // Con clase, el motivo guardado es el de la lista fija (más la nota de quien carga).
  const nota = (p.nota ?? '').trim().slice(0, 80);
  const motivo = clase
    ? clase === 'regalo_arranque' || !nota
      ? etiquetaMotivoRecibo(clase, 'es')
      : `${etiquetaMotivoRecibo(clase, 'es')} · ${nota}`
    : p.motivo.trim();
  if (motivo.length < 3) throw new ErrorDatos('Escribe el motivo de la carga.', 'motivo', 422);
  const cuenta = await cuentaDeConductor(db, p.conductorId);
  if (p.monto > topesSaldoDe(cuenta.moneda).cargaMaxima)
    throw new ErrorDatos('Esa carga pasa el máximo permitido de Divoox por carga.', 'monto', 422);
  const fiado = clase === 'fiado';
  const id = p.clave ? await idCargaConClave(p.conductorId, p.clave) : nuevoId();
  const yaEsta = () =>
    db.prepare('SELECT 1 AS si FROM cargas_saldo_conductor WHERE id = ?').bind(id).first();
  // El mismo pedido otra vez (doble toque, reintento de la red): se devuelve lo que ya se hizo.
  if (p.clave && (await yaEsta()))
    return cargaHecha(db, id, p.conductorId, cuenta, fiado, { monto: p.monto, motivo });
  // C-BONO-UNA-VEZ (2 dic 2026, Richard: «esto no debería pasar con nadie»): el «Regalo de arranque»
  // dado a mano ES el bono de bienvenida. Se guarda como tal (`regalo_nuevo`), y la regla de la base
  // (un `regalo_nuevo` por conductor) no deja dar un segundo por ningún camino.
  // Un fiado nunca es el regalo de arranque, diga lo que diga su texto.
  const esBono = clase ? clase === 'regalo_arranque' : esMotivoRegaloArranque(motivo);
  if (esBono) {
    const u = await db
      .prepare('SELECT creado_en FROM usuarios WHERE id = ?')
      .bind(p.conductorId)
      .first<{ creado_en: string | null }>();
    if (await bonoCerradoPara(db, 'conductores', u?.creado_en))
      throw new ErrorDatos(
        'El regalo de bienvenida ya terminó: esta cuenta ya no lo recibe.',
        'motivo',
        409,
      );
    const antes = await db
      .prepare(`SELECT ${cobroComoCliente('?1')} AS si`)
      .bind(p.conductorId)
      .first<{ si: number }>();
    if (Number(antes?.si) === 1)
      throw new ErrorDatos(
        'Ese conductor ya recibió su bono de bienvenida: es uno solo por cuenta.',
        'motivo',
        409,
      );
  }
  const tope = fiadoMaximoDe(cuenta.moneda);
  const comun = {
    conductorId: p.conductorId,
    zonaId: cuenta.zonaId,
    pais: cuenta.pais,
    moneda: cuenta.moneda,
    monto: p.monto,
    autorId: p.autorId,
  };
  const res = await db.batch([
    ...sentenciasCarga(db, {
      ...comun,
      id,
      tipo: esBono ? 'regalo_nuevo' : 'manual',
      motivo,
      comprobante: p.comprobante.trim(),
      ...(fiado ? { topeDeuda: tope } : {}),
    }),
    // C-FIADO-RECIBO: la deuda y el recibo nacen en el MISMO lote que la carga, o no nace nada.
    ...(fiado ? [sentenciaFiadoDeCarga(db, { ...comun, id, nota })] : []),
    sentenciaRecibo(db, { ...comun, clase: 'carga', referencia: id, motivo: clase ?? 'otro' }),
    // C-BONO-PASA-A-CONDUCTOR: su regalo de cliente intacto se cierra en el mismo lote.
    ...(esBono ? sentenciasPasarBonoCliente(db, p.conductorId, id) : []),
  ]);
  if (!Number(res[0]?.meta?.changes ?? 0)) {
    if (esBono)
      throw new ErrorDatos(
        'Ese conductor ya recibió su bono de bienvenida: es uno solo por cuenta.',
        'motivo',
        409,
      );
    // Dos pedidos iguales a la vez: el otro ya la hizo.
    if (await yaEsta()) return cargaHecha(db, id, p.conductorId, cuenta, fiado);
    if (fiado) {
      const debe = await deudaFiado(db, p.conductorId, cuenta.moneda);
      throw new ErrorDatos(
        `Esta persona ya debe ${formatearMonto(debe, cuenta.moneda, 'es')} de fiado. Con esta carga pasaría el máximo de ${formatearMonto(tope, cuenta.moneda, 'es')} que se le puede fiar.`,
        'monto',
        422,
      );
    }
    throw new ErrorDatos('No se pudo guardar la carga. Intenta de nuevo.', undefined, 409);
  }
  return cargaHecha(db, id, p.conductorId, cuenta, fiado);
}

// ───────────────────── Regalo de arranque para conductores nuevos ─────────────────────

/**
 * C-PRESUPUESTO-CIUDAD-PROPIO (7 dic 2026): lo que sale por la regla de arranque de la ciudad (sola,
 * por el equipo o a mano desde el panel). El regalo «para todas las cuentas» y el de campaña son
 * también `regalo_nuevo`, pero tienen su propia bolsa: no gastan el presupuesto de la ciudad.
 */
const DE_LA_CIUDAD = `lower(c.motivo) IN (${[
  'Regalo de arranque de Divoox',
  'Regalo de arranque de Divoox (dado por el equipo)',
  ...MOTIVOS_REGALO_ARRANQUE,
]
  .map((m) => `'${m.toLowerCase()}'`)
  .join(', ')})`;
/** Lo gastado de la bolsa de la ciudad `zona` (las cuentas de prueba no la gastan). */
// C-RELOJ-LIVIANO (15 dic 2026): entra por el índice `cargas_saldo_regalo_zona` (zona y fecha, solo los
// regalos de arranque) y mira si la cuenta es de prueba por su llave. Antes recorría todos los
// regalos y la lista de cuentas de prueba por cada ciudad: unas 100.000 filas por vuelta del aviso
// del 80 %. Mismo resultado: `conductor_id` nunca es NULL.
const dadoEn = (zona: string, extra = '') =>
  `(SELECT COALESCE(SUM(c.monto), 0) FROM cargas_saldo_conductor c WHERE c.tipo = 'regalo_nuevo' AND c.zona_id = ${zona} AND ${DE_LA_CIUDAD} AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = c.conductor_id AND u.es_prueba = 1)${extra})`;
const SQL_DADO = dadoEn('g.zona_id');
/** C-REGALO-CONDUCTOR-TOPE-VENCE: lo regalado en la ciudad en las últimas 24 horas. */
const SQL_DADO_24H = dadoEn('g.zona_id', " AND c.creado_en > datetime('now', '-1 day')");

/**
 * Una cuenta nunca cobra los 5 $ dos veces: quien los recibió como CLIENTE y ya los USÓ (o se le
 * vencieron) no los recibe como conductor. Si siguen intactos, no frena: pasan a su saldo de
 * conductor (C-BONO-PASA-A-CONDUCTOR). `?id` = el parámetro con la cuenta.
 */
export const cobroComoCliente = (id: string) =>
  `((EXISTS (SELECT 1 FROM saldo_bienvenidas b WHERE b.cliente_id = ${id}) OR EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = ${id} AND l.origen = 'bienvenida')) AND ${loteClienteIntacto(id)} IS NULL)`;

/**
 * C-REGALO-ESPERA (30 nov 2026, prueba real de los 5 $): cuánto le regalaría HOY su ciudad a este
 * conductor nuevo cuando quede listo (0 si no le toca: ya lo tuvo, cuenta anterior al encendido, regalo
 * apagado o presupuesto agotado). Solo lee. «Te falta» lo usa para decirle que sus 5 $ lo esperan en vez
 * de pedirle que recargue lo que el regalo va a cubrir.
 */
export async function regaloConductorPorDar(db: D1Database, conductorId: string): Promise<number> {
  let cuenta: Awaited<ReturnType<typeof cuentaDeConductor>>;
  try {
    cuenta = await cuentaDeConductor(db, conductorId);
  } catch {
    return 0;
  }
  // C-REGALO-POR-DAR-RECORDADO (14 dic 2026): lo de la ciudad (monto, presupuesto y lo ya dado) se
  // recuerda 60 s por zona: «Te falta» lo preguntaba en cada carga y era la consulta que más leía
  // (1,35 millones de filas en media hora). Esto SOLO informa; dar el regalo
  // (darRegaloConductorNuevo) vuelve a comprobar el presupuesto contra la base, sin memoria.
  const ciudad = await recordarPorBase(db, `regalo-arranque|${cuenta.zonaId}`, () =>
    db
      .prepare(
        `SELECT g.monto, g.presupuesto, ${SQL_DADO} AS dado,
                COALESCE(g.encendido_en, g.actualizado_en) AS desde
           FROM regalo_conductor_nuevo g WHERE g.zona_id = ?1 AND g.activo = 1`,
      )
      .bind(cuenta.zonaId)
      .first<{ monto: number; presupuesto: number; dado: number; desde: string | null }>(),
  );
  if (!ciudad) return 0;
  // C-FLOTA-REGIMEN: en una flota trabaja sin recargar; el regalo de arranque no le toca.
  if (await enFlota(db, conductorId)) return 0;
  const yo = await db
    .prepare(
      `SELECT (EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = ?1 AND c.tipo = 'regalo_nuevo') OR ${cobroComoCliente('?1')}) AS ya,
              (SELECT u.creado_en FROM usuarios u WHERE u.id = ?1) AS creado`,
    )
    .bind(conductorId)
    .first<{ ya: number; creado: string | null }>();
  // «Nuevo»: la cuenta nació desde que la ciudad encendió el regalo (la misma comparación de texto que
  // hacía la base con sus fechas «AAAA-MM-DD HH:MM:SS»).
  const nuevo = yo?.creado != null && ciudad.desde != null && yo.creado >= ciudad.desde;
  const g = {
    ...ciudad,
    ya: Number(yo?.ya ?? 0),
    nuevo: nuevo ? 1 : 0,
    creado: yo?.creado ?? null,
  };
  if (!g || Number(g.ya) === 1 || Number(g.nuevo) !== 1) return 0;
  // C-FIN-BONO-12DIC: tras el corte no se le dice que sus 5 $ lo esperan.
  if (await bonoCerradoPara(db, 'conductores', g.creado)) return 0;
  return Math.max(
    0,
    Math.min(
      Number(g.monto),
      topesSaldoDe(cuenta.moneda).regaloNuevoMaximo,
      Number(g.presupuesto) - Number(g.dado),
    ),
  );
}

/**
 * Al aprobarse un conductor (o la primera vez que se conecta con permiso para trabajar): si su ciudad
 * tiene el regalo de arranque encendido y le queda presupuesto, recibe el saldo UNA vez en la vida
 * (índice único). La misma sentencia comprueba el presupuesto (el último puede recibir menos, lo que
 * queda) y el tope del día de la ciudad (C-REGALO-CONDUCTOR-TOPE-VENCE): si hoy ya no cabe el regalo
 * entero, espera; se le da al conectarse cuando vuelva a caber. Devuelve el monto dado o 0.
 */
export async function darRegaloConductorNuevo(
  db: D1Database,
  conductorId: string,
  /** Tramo 1: con el entorno, le llega el aviso del saldo regalado. */
  env?: Env,
  /**
   * C-REGALO-ARRANQUE-LOTE (30 nov 2026, roadmap 0.45): el equipo lo da a mano desde Verificaciones.
   * Sigue siendo una vez en la vida y dentro del presupuesto de la ciudad, pero vale también para cuentas
   * de antes del encendido y no espera el tope del día (lo decidió una persona, con su nombre).
   */
  opciones: { manual?: boolean } = {},
) {
  const manual = opciones.manual === true;
  let cuenta: Awaited<ReturnType<typeof cuentaDeConductor>>;
  try {
    cuenta = await cuentaDeConductor(db, conductorId);
  } catch {
    return 0;
  }
  // C-FLOTA-REGIMEN: ni solo ni a mano a quien está en una flota (su regalo se puso en cero al entrar).
  if (await enFlota(db, conductorId)) return 0;
  const g = await db
    .prepare(
      `SELECT g.monto, g.presupuesto, g.tope_diario, ${SQL_DADO} AS dado, ${SQL_DADO_24H} AS dado_24h,
              (EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = ?2 AND c.tipo = 'regalo_nuevo') OR ${cobroComoCliente('?2')}) AS ya,
              (SELECT u.creado_en FROM usuarios u WHERE u.id = ?2) >= COALESCE(g.encendido_en, g.actualizado_en) AS nuevo,
              (SELECT u.creado_en FROM usuarios u WHERE u.id = ?2) AS creado
         FROM regalo_conductor_nuevo g WHERE g.zona_id = ?1 AND g.activo = 1`,
    )
    .bind(cuenta.zonaId, conductorId)
    .first<{
      monto: number;
      presupuesto: number;
      tope_diario: number | null;
      dado: number;
      dado_24h: number;
      ya: number;
      nuevo: number | null;
      creado: string | null;
    }>();
  // Solo conductores NUEVOS: cuentas creadas desde que la ciudad encendió el regalo. Encenderlo no
  // le regala a quien ya estaba registrado.
  if (!g || Number(g.ya) === 1 || (!manual && Number(g.nuevo) !== 1)) return 0;
  // C-CUPOS-PRIMERO (8 dic 2026, contrato de Valencia y Maracay): en la zona con cupo de campaña
  // encendido y con lugar para su vehículo, ese regalo va primero (lo paga el aporte del Gerente de
  // Zona); el de arranque de Divoox queda para cuando el cupo se llene. Es el mismo hueco de «una vez en
  // la vida»: nunca recibe los dos. Importado al vuelo para no cerrar un ciclo entre módulos.
  if (!manual) {
    const { entregarCampana } = await import('./cuposCampana');
    const campana = await entregarCampana(env, db, conductorId);
    if (campana > 0) return campana;
  }
  // C-FIN-BONO-12DIC: ni solo ni a mano para una cuenta creada desde el corte (o con el plazo vencido).
  if (await bonoCerradoPara(db, 'conductores', g.creado)) return 0;
  const monto = Math.min(
    Number(g.monto),
    topesSaldoDe(cuenta.moneda).regaloNuevoMaximo,
    Number(g.presupuesto) - Number(g.dado),
  );
  if (monto <= 0) return 0;
  // El tope del día no parte el regalo: o cabe entero hoy, o espera.
  if (!manual && g.tope_diario != null && Number(g.dado_24h) + monto > Number(g.tope_diario))
    return 0;
  const id = nuevoId();
  const [ins, , , , diferencia] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, vence_en)
         SELECT ?1, ?2, g.zona_id, ?3, ?4, ?5, 'regalo_nuevo',
                CASE WHEN ?7 = 1 THEN 'Regalo de arranque de Divoox (dado por el equipo)' ELSE 'Regalo de arranque de Divoox' END,
                CASE WHEN g.vigencia_dias IS NULL THEN NULL ELSE datetime('now', '+' || g.vigencia_dias || ' days') END
           FROM regalo_conductor_nuevo g
          WHERE g.zona_id = ?6 AND g.activo = 1 AND ${SQL_DADO} + ?5 <= g.presupuesto
            AND NOT ${cobroComoCliente('?2')}
            AND (?7 = 1 OR (SELECT u.creado_en FROM usuarios u WHERE u.id = ?2) >= COALESCE(g.encendido_en, g.actualizado_en))
            AND (?7 = 1 OR g.tope_diario IS NULL OR ${SQL_DADO_24H} + ?5 <= g.tope_diario)`,
      )
      .bind(id, conductorId, cuenta.pais, cuenta.moneda, monto, cuenta.zonaId, manual ? 1 : 0),
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'prepago', ?, ?, ?, 'carga_regalo_nuevo', ? WHERE EXISTS (SELECT 1 FROM cargas_saldo_conductor WHERE id = ?)`,
    ).bind(
      crypto.randomUUID(),
      conductorId,
      cuenta.pais,
      cuenta.moneda,
      monto,
      `carga-saldo:${id}`,
      id,
    ),
    // C-BONO-PASA-A-CONDUCTOR: su regalo de cliente intacto se cierra en el mismo lote.
    ...sentenciasPasarBonoCliente(db, conductorId, id),
    // Presupuesto agotado: el regalo de la ciudad se apaga solo.
    db
      .prepare(
        `UPDATE regalo_conductor_nuevo SET activo = 0, actualizado_en = datetime('now')
          WHERE zona_id = ? AND activo = 1 AND ${dadoEn('regalo_conductor_nuevo.zona_id')} >= presupuesto`,
      )
      .bind(cuenta.zonaId),
  ]);
  if (!ins?.meta.changes) return 0;
  const acreditado =
    monto + Number((diferencia?.results?.[0] as { monto: number } | undefined)?.monto ?? 0);
  await avisarSaldoRecargado(env, db, conductorId, acreditado, cuenta.moneda, true);
  return acreditado;
}

export async function leerRegalosConductorNuevo(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT g.zona_id, g.monto, g.presupuesto, g.activo, g.tope_diario, g.vigencia_dias, g.encendido_en, ${SQL_DADO} AS dado,
              ${SQL_DADO_24H} AS dado_24h, (SELECT COUNT(*) FROM cargas_saldo_conductor c WHERE c.tipo = 'regalo_nuevo' AND c.zona_id = g.zona_id) AS conductores
         FROM regalo_conductor_nuevo g`,
    )
    .all<{
      zona_id: string;
      monto: number;
      presupuesto: number;
      activo: number;
      tope_diario: number | null;
      vigencia_dias: number | null;
      encendido_en: string | null;
      dado: number;
      dado_24h: number;
      conductores: number;
    }>();
  return results.map((r) => ({
    zonaId: r.zona_id,
    monto: Number(r.monto),
    presupuesto: Number(r.presupuesto),
    activo: Number(r.activo) === 1,
    dado: Number(r.dado),
    restante: Math.max(0, Number(r.presupuesto) - Number(r.dado)),
    conductores: Number(r.conductores),
    topeDiario: r.tope_diario == null ? null : Number(r.tope_diario),
    vigenciaDias: r.vigencia_dias == null ? null : Number(r.vigencia_dias),
    dadoUltimas24h: Number(r.dado_24h),
    encendidoEn: r.encendido_en,
  }));
}

export async function guardarRegaloConductorNuevo(
  db: D1Database,
  p: {
    zonaId: string;
    monto: number;
    presupuesto: number;
    activo: boolean;
    autorId: string;
    /** C-REGALO-CONDUCTOR-TOPE-VENCE: null = sin tope del día. */
    topeDiario?: number | null;
    /** null = el regalo no vence. */
    vigenciaDias?: number | null;
  },
) {
  const zona = await db
    .prepare('SELECT id, moneda FROM zonas WHERE id = ?')
    .bind(p.zonaId)
    .first<{ id: string; moneda: string }>();
  if (!zona) throw new ErrorDatos('Una de las ciudades no existe.', 'zonaId', 422);
  const topes = topesSaldoDe(zona.moneda);
  if (p.monto > topes.regaloNuevoMaximo)
    throw new ErrorDatos(
      'Ese regalo pasa el máximo permitido de Divoox por conductor.',
      'monto',
      422,
    );
  if (p.presupuesto > topes.presupuestoRegaloNuevoMaximo)
    throw new ErrorDatos('Ese presupuesto pasa el máximo permitido de Divoox.', 'presupuesto', 422);
  const dado = Number(
    (
      await db
        .prepare(
          `SELECT COALESCE(SUM(c.monto), 0) AS s FROM cargas_saldo_conductor c WHERE c.tipo = 'regalo_nuevo' AND c.zona_id = ? AND ${DE_LA_CIUDAD}`,
        )
        .bind(p.zonaId)
        .first<{ s: number }>()
    )?.s ?? 0,
  );
  const topeDiario = p.topeDiario ?? null;
  const vigenciaDias = p.vigenciaDias ?? null;
  if (topeDiario != null && topeDiario < p.monto)
    throw new ErrorDatos(
      'El tope del día tiene que alcanzar al menos para un regalo entero.',
      'topeDiario',
      422,
    );
  if (topeDiario != null && topeDiario > p.presupuesto)
    throw new ErrorDatos('El tope del día no puede pasar el presupuesto.', 'topeDiario', 422);
  if (vigenciaDias != null && (vigenciaDias < 1 || vigenciaDias > VIGENCIA_REGALO_MAXIMA_DIAS))
    throw new ErrorDatos(
      `La vigencia va de 1 a ${VIGENCIA_REGALO_MAXIMA_DIAS} días.`,
      'vigenciaDias',
      422,
    );
  if (p.presupuesto < dado)
    throw new ErrorDatos(
      'El presupuesto no puede quedar por debajo de lo que ya se gastó y está apartado.',
      'presupuesto',
      422,
    );
  if (p.activo && p.presupuesto - dado <= 0)
    throw new ErrorDatos(
      'Este regalo no tiene presupuesto. Súbele el presupuesto para encenderlo.',
      'presupuesto',
      409,
    );
  const antes = (await leerRegalosConductorNuevo(db)).find((r) => r.zonaId === p.zonaId) ?? null;
  await db
    .prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, actualizado_por, tope_diario, vigencia_dias, encendido_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(zona_id) DO UPDATE SET monto = excluded.monto, presupuesto = excluded.presupuesto,
         activo = excluded.activo, actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now'),
         tope_diario = excluded.tope_diario, vigencia_dias = excluded.vigencia_dias,
         -- C-REGALO-ENCENDIDO-FIJO: «nuevo desde» es el PRIMER encendido de la ciudad; apagar y volver a
         -- encender no lo mueve (antes dejaba sin regalo a quien se registró y se aprobó en medio).
         encendido_en = CASE WHEN regalo_conductor_nuevo.encendido_en IS NOT NULL THEN regalo_conductor_nuevo.encendido_en
                             WHEN excluded.activo = 0 THEN NULL
                             ELSE datetime('now') END`,
    )
    .bind(
      p.zonaId,
      p.monto,
      p.presupuesto,
      p.activo ? 1 : 0,
      p.autorId,
      topeDiario,
      vigenciaDias,
      p.activo ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
    )
    .run();
  const despues = (await leerRegalosConductorNuevo(db)).find((r) => r.zonaId === p.zonaId);
  // Cada cambio del regalo (monto, presupuesto, tope, vigencia, encendido) queda con su autor.
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      p.autorId,
      'regalo_conductor_nuevo',
      `regalo-conductor-nuevo:${p.zonaId}`,
      JSON.stringify(antes),
      JSON.stringify(despues ?? null),
    )
    .run();
  return despues;
}

// ───────────────────── Vista de conductores por ciudad ─────────────────────

/**
 * Los conductores de una ciudad con su saldo, sus carreras y lo que Divoox les debe por regalos.
 * «Activo» = conectado ahora o con una carrera terminada en los últimos 7 días.
 */
export async function conductoresDeCiudad(db: D1Database, zonaId: string) {
  const { pais, moneda } = await paisDeZona(db, zonaId);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, r.conectado,
         (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = u.id AND l.bolsillo = 'prepago' AND l.pais = ?2 AND l.moneda = ?3) AS saldo,
         (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = u.id AND l.bolsillo = 'reservado' AND l.pais = ?2 AND l.moneda = ?3) AS reservado,
         (SELECT COALESCE(SUM(m.monto), 0) FROM movimientos m WHERE m.usuario_id = u.id) AS ganancias,
         (SELECT COUNT(*) FROM operaciones o WHERE o.conductor_id = u.id AND o.estado_general = 'terminada') AS carreras,
         (SELECT COUNT(*) FROM operaciones o WHERE o.conductor_id = u.id AND o.estado_general = 'terminada' AND o.actualizado_en > datetime('now', '-7 days')) AS carreras_7d,
         (SELECT COUNT(*) FROM pedidos p WHERE p.repartidor_id = u.id AND p.estado = 'entregado') AS pedidos,
         (SELECT MAX(o.actualizado_en) FROM operaciones o WHERE o.conductor_id = u.id AND o.estado_general = 'terminada') AS ultima,
         EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo') AS con_regalo,
         u.telefono,
         (SELECT group_concat(v.placa, ' ') FROM vehiculos v WHERE v.conductor_id = u.id AND v.placa != '') AS placas,
         ${sqlDeudaFiado('u.id', '?3')} AS debe
         FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.zona_id = ?1 AND u.rol = 'repartidor' AND u.activo = 1
        ORDER BY r.conectado DESC, u.nombre LIMIT 500`,
    )
    .bind(zonaId, pais, moneda)
    .all<Record<string, unknown>>();
  const conductores = results.map((r) => {
    const carreras7d = Number(r.carreras_7d);
    return {
      id: String(r.id),
      nombre: String(r.nombre),
      conectado: Number(r.conectado) === 1,
      activo: Number(r.conectado) === 1 || carreras7d > 0,
      saldo: Number(r.saldo),
      reservado: Number(r.reservado),
      ganancias: Number(r.ganancias),
      carreras: Number(r.carreras),
      carreras7d,
      pedidos: Number(r.pedidos),
      ultimaCarrera: r.ultima == null ? null : String(r.ultima),
      regaloArranque: Number(r.con_regalo) === 1,
      // C-FIADO-RECIBO: para buscar por celular o placa, y lo que debe de fiado (en rojo).
      celular: r.telefono == null ? '' : String(r.telefono),
      placas: r.placas == null ? '' : String(r.placas),
      debe: Number(r.debe),
    };
  });
  return {
    zonaId,
    pais,
    moneda,
    total: conductores.length,
    activos: conductores.filter((c) => c.activo).length,
    conectados: conductores.filter((c) => c.conectado).length,
    sinSaldo: conductores.filter((c) => c.saldo <= 0).length,
    debenFiado: conductores.filter((c) => c.debe > 0).length,
    totalFiado: conductores.reduce((t, c) => t + Math.max(0, c.debe), 0),
    conductores,
  };
}

/** Las últimas cargas a mano y regalos de saldo de un conductor (para su ficha y su app). */
export async function cargasDeConductor(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      // C-AGENTE-DIVOOX: el saldo comprado a un Agente Divoox sale en la misma lista (tipo «agente»).
      // Una app anterior, que no conoce ese tipo, muestra el motivo tal cual.
      `SELECT * FROM (
         SELECT c.id, c.monto, c.moneda, c.tipo, c.motivo, c.comprobante, c.creado_en, replace(a.nombre, 'Tumbite', 'Divoox') AS autor
           FROM cargas_saldo_conductor c LEFT JOIN usuarios a ON a.id = c.autor_id
          WHERE c.conductor_id = ?1
         UNION ALL
         SELECT v.id, v.monto, v.moneda, 'agente', 'Agente Divoox · ' || g.nombre, '', v.creado_en, g.nombre
           FROM ventas_saldo_agente v JOIN agentes g ON g.id = v.agente_id
          WHERE v.conductor_id = ?1
       ) ORDER BY creado_en DESC LIMIT 30`,
    )
    .bind(conductorId)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    id: String(r.id),
    monto: Number(r.monto),
    moneda: String(r.moneda),
    tipo: String(r.tipo),
    motivo: String(r.motivo),
    comprobante: String(r.comprobante),
    autor: r.autor == null ? null : String(r.autor),
    creadoEn: String(r.creado_en),
  }));
}

/**
 * El conductor pasa a su saldo, con un toque, lo que Divoox le debe por los regalos de sus pasajeros
 * (está en «ganancias»). Sale de ganancias y entra al saldo prepago, una sola vez por pedido y nunca
 * más de lo que tiene por cobrar de regalos.
 * C-GANANCIAS-A-SALDO (8 dic 2026, Richard): con `pedido` pasa solo esa parte («Pasar todo» o el monto
 * que escribe); si pide más de lo que tiene, pasa lo que tiene, nunca de más.
 */
export async function regalosASaldo(
  db: D1Database,
  conductorId: string,
  pedido?: number,
  clave?: string,
) {
  // C-TRASPASO-UNICO. La clave se limita al conductor autenticado. Las apps anteriores
  // y el uso interno de crédito conservan el identificador nuevo por operación.
  const id = clave ? await sha256(`traspaso:${conductorId}:${clave}`) : nuevoId();
  async function recuperar() {
    if (!clave) return null;
    const anterior = await db
      .prepare(
        `SELECT monto, moneda, pais FROM cargas_saldo_conductor
        WHERE id = ? AND conductor_id = ? AND tipo = 'regalo_a_saldo'`,
      )
      .bind(id, conductorId)
      .first<{ monto: number; moneda: string; pais: string }>();
    if (!anterior) return null;
    if (anterior.monto !== pedido)
      throw new ErrorDatos('Ese traspaso ya se confirmó con otro monto.', undefined, 409);
    return {
      monto: anterior.monto,
      moneda: anterior.moneda,
      saldo: await saldoLibro(db, conductorId, 'prepago', anterior.pais, anterior.moneda),
      repetido: true,
    };
  }
  async function recuperarORechazar(mensaje: string) {
    // Otra petición pudo confirmar entre la lectura inicial y el lote.
    const hecho = await recuperar();
    if (hecho) return hecho;
    throw new ErrorDatos(mensaje, undefined, 409);
  }
  const confirmado = await recuperar();
  if (confirmado) return confirmado;
  const { porCobrarRegalos, COBRADO_POR_DIVOOX } = await import('./regalosDivoox');
  const pendiente = await porCobrarRegalos(db, conductorId);
  if (!pendiente || pendiente.monto <= 0)
    return recuperarORechazar('No tienes regalos por pasar a tu saldo.');
  const cuenta = await cuentaDeConductor(db, conductorId);
  // C-RETIRO-SOLO-GANANCIAS: lo de los regalos está en sus ganancias; si ya lo retiró (pago móvil o
  // cobro en la oficina), no se pasa otra vez al saldo. Nunca más de lo que queda en ganancias.
  const g = await db
    .prepare(`SELECT ${sqlGanancias('?1')} AS ganancias`)
    .bind(conductorId)
    .first<{ ganancias: number }>();
  const m = Math.min(
    pendiente.monto,
    Math.max(0, Number(g?.ganancias ?? 0)),
    pedido && pedido > 0 ? Math.floor(pedido) : Number.POSITIVE_INFINITY,
  );
  if (m <= 0) return recuperarORechazar('Lo de tus regalos ya salió de tus ganancias.');
  if (clave && pedido !== m)
    return recuperarORechazar(
      `Cambiaron tus ganancias. Puedes pasar hasta ${(m / 100).toFixed(2)} ${pendiente.moneda}. Revisa el monto antes de confirmar.`,
    );
  // C-SALDO-CLIENTE: lo acreditado suma los regalos por código Y lo cubierto por el Saldo Divoox.
  // La carga nace SOLO si lo acreditado menos lo ya pagado o pasado sigue cubriendo el monto: dos
  // toques a la vez no pasan dos veces lo mismo. Carga y pago usan el mismo id, libro
  // tiene referencia única y el ajuste necesita también su propia clave primaria estable.
  const [, , , mov] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, autor_id)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, 'regalo_a_saldo', 'Regalos de pasajeros pasados al saldo', ?2
          WHERE (SELECT COALESCE(SUM(monto), 0) FROM (${COBRADO_POR_DIVOOX}) WHERE conductor_id = ?2 AND moneda = ?5)
              - (SELECT COALESCE(SUM(monto), 0) FROM pagos_regalo_conductor WHERE conductor_id = ?2 AND moneda = ?5) >= ?6
            AND ${sqlGanancias('?2')} >= ?6`,
      )
      .bind(id, conductorId, cuenta.zonaId, pendiente.pais, pendiente.moneda, m),
    escribirEnLibro(
      db,
      `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?, ?, 'prepago', ?, ?, ?, 'carga_regalo_a_saldo', ?, ? WHERE EXISTS (SELECT 1 FROM cargas_saldo_conductor WHERE id = ?)`,
    ).bind(
      crypto.randomUUID(),
      conductorId,
      pendiente.pais,
      pendiente.moneda,
      m,
      `carga-saldo:${id}`,
      conductorId,
      id,
    ),
    db
      .prepare(
        `INSERT OR IGNORE INTO pagos_regalo_conductor (id, conductor_id, monto, moneda, pais, referencia, pagado_por)
         SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM cargas_saldo_conductor WHERE id = ?)`,
      )
      .bind(id, conductorId, m, pendiente.moneda, pendiente.pais, `saldo:${id}`, conductorId, id),
    db
      .prepare(
        `INSERT OR IGNORE INTO movimientos (id, usuario_id, monto, concepto, referencia)
         SELECT ?, ?, ?, 'ajuste', ? WHERE EXISTS (SELECT 1 FROM pagos_regalo_conductor WHERE id = ?)`,
      )
      .bind(clave ? id : nuevoId(), conductorId, -m, `regalo-a-saldo:${id}`, id),
  ]);
  if (!mov?.meta.changes) return recuperarORechazar('No tienes regalos por pasar a tu saldo.');
  return {
    monto: m,
    moneda: pendiente.moneda,
    saldo: await saldoLibro(db, conductorId, 'prepago', pendiente.pais, pendiente.moneda),
  };
}

// ───────────────────── C-BONO-VISIBLE: el estado del bono, para el panel ─────────────────────

/**
 * C-BONO-VISIBLE (1 dic 2026): los datos del bono de bienvenida de un conductor, en UNA columna JSON
 * (sirve igual para una ficha que para cada fila de Verificaciones; solo lee). `usuario` es la columna
 * con el id del conductor y `zona` la de su ciudad (la misma que usa `cuentaDeConductor`).
 */
export const bonoSql = (usuario: string, zona: string) => `json_object(
    'flota', ${sqlEnFlota(usuario)},
    'dado', (SELECT ${montoRegaloConTraslado} FROM cargas_saldo_conductor c WHERE c.conductor_id = ${usuario} AND c.tipo = 'regalo_nuevo'),
    'dadoEn', (SELECT c.creado_en FROM cargas_saldo_conductor c WHERE c.conductor_id = ${usuario} AND c.tipo = 'regalo_nuevo'),
    'monedaDado', (SELECT c.moneda FROM cargas_saldo_conductor c WHERE c.conductor_id = ${usuario} AND c.tipo = 'regalo_nuevo'),
    'motivoDado', (SELECT c.motivo FROM cargas_saldo_conductor c WHERE c.conductor_id = ${usuario} AND c.tipo = 'regalo_nuevo'),
    'zona', ${zona},
    'creado', (SELECT x.creado_en FROM usuarios x WHERE x.id = ${usuario}),
    'comoCliente', ${cobroComoCliente(usuario)},
    'ciudad', json((SELECT json_object('activo', g.activo, 'monto', g.monto, 'restante', g.presupuesto - ${SQL_DADO},
        'topeDia', g.tope_diario, 'dado24h', ${SQL_DADO_24H},
        'nueva', (SELECT x.creado_en FROM usuarios x WHERE x.id = ${usuario}) >= COALESCE(g.encendido_en, g.actualizado_en))
      FROM regalo_conductor_nuevo g WHERE g.zona_id = ${zona})))`;

type DatosBono = {
  dado: number | null;
  dadoEn: string | null;
  monedaDado: string | null;
  motivoDado: string | null;
  zona: string | null;
  creado?: string | null;
  /** C-BONO-PASA-A-CONDUCTOR: ya cobró y usó (o venció) sus 5 $ como cliente. */
  comoCliente?: number | null;
  /** C-FLOTA-REGIMEN: está en la flota de un Socio de Flota. */
  flota?: number | null;
  ciudad: {
    activo: number;
    monto: number;
    restante: number;
    topeDia: number | null;
    dado24h: number;
    nueva: number | null;
  } | null;
};

/** El estado del bono a partir de la columna de `bonoSql` y la moneda del saldo de su ciudad. */
export function leerBono(
  texto: unknown,
  moneda: string,
  /** C-FIN-BONO-12DIC: el plazo de gracia de la configuración (`corteBono`). */
  corte: CorteBono = { fin: null, gracia: null },
): BonoBienvenida {
  let d: DatosBono;
  try {
    d = (typeof texto === 'string' ? JSON.parse(texto) : texto) as DatosBono;
  } catch {
    return { estado: 'sin_derecho', motivo: 'sin_ciudad' };
  }
  if (d?.dado != null)
    return {
      estado: 'entregado',
      monto: Number(d.dado),
      moneda: d.monedaDado ?? moneda,
      fecha: d.dadoEn ?? '',
      manual: /equipo/i.test(d.motivoDado ?? ''),
    };
  // C-FLOTA-REGIMEN: en una flota no le toca (trabaja sin recargar).
  if (Number(d?.flota) === 1) return { estado: 'sin_derecho', motivo: 'en_flota' };
  // C-FIN-BONO-12DIC: sin regalo para las cuentas desde el corte (o con el plazo vencido).
  const fin = motivoFinBono(d?.creado, corte);
  if (fin) return { estado: 'sin_derecho', motivo: fin };
  if (Number(d?.comoCliente) === 1)
    return { estado: 'sin_derecho', motivo: 'cobrado_como_cliente' };
  if (!d?.zona) return { estado: 'sin_derecho', motivo: 'sin_ciudad' };
  const g = d.ciudad;
  if (!g) return { estado: 'sin_derecho', motivo: 'ciudad_sin_bono' };
  const monto = Math.min(Number(g.monto), topesSaldoDe(moneda).regaloNuevoMaximo);
  // Se apaga solo al agotarse: sin presupuesto, aunque esté apagado, el motivo es ese.
  if (Number(g.restante) <= 0)
    return { estado: 'sin_derecho', motivo: 'presupuesto_agotado', monto, moneda };
  if (Number(g.activo) !== 1) return { estado: 'sin_derecho', motivo: 'ciudad_sin_bono' };
  if (Number(g.nueva) !== 1)
    return { estado: 'sin_derecho', motivo: 'cuenta_anterior', monto, moneda };
  const aDar = Math.min(monto, Number(g.restante));
  if (g.topeDia != null && Number(g.dado24h) + aDar > Number(g.topeDia))
    return { estado: 'pendiente', motivo: 'tope_del_dia', monto: aDar, moneda };
  return { estado: 'pendiente', motivo: 'falta_listo', monto: aDar, moneda };
}

/** El estado del bono de UN conductor (la ficha). */
export async function bonoBienvenidaDe(
  db: D1Database,
  conductorId: string,
): Promise<BonoBienvenida> {
  const f = await db
    .prepare(
      `SELECT ${bonoSql('u.id', zonaRealSql('r', 'u'))} AS bono
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(conductorId)
    .first<{ bono: string }>();
  if (!f) return { estado: 'sin_derecho', motivo: 'sin_ciudad' };
  const zona = (JSON.parse(f.bono) as DatosBono).zona;
  const moneda = zona ? (await paisDeZona(db, zona)).moneda : 'USD';
  return leerBono(f.bono, moneda, await corteBono(db, 'conductores'));
}

/** C-BONO-VISIBLE: el bono de los conductores de una página de Verificaciones (una lectura). */
export async function bonosDeVarios(
  db: D1Database,
  ids: string[],
): Promise<Map<string, BonoBienvenida>> {
  const salida = new Map<string, BonoBienvenida>();
  if (!ids.length) return salida;
  const { results } = await db
    .prepare(
      // Entra por la lista de ids (json_each): nunca recorre a todos los conductores.
      // (CROSS JOIN fija el orden en SQLite; el rol se mira después para no usar su índice.)
      `SELECT u.id, u.rol, ${bonoSql('u.id', zonaRealSql('r', 'u'))} AS bono
         FROM json_each(?) j CROSS JOIN usuarios u ON u.id = j.value
         LEFT JOIN repartidores r ON r.usuario_id = u.id`,
    )
    .bind(JSON.stringify(ids))
    .all<{ id: string; rol: string; bono: string }>();
  const monedas = new Map<string, string>();
  const corte = await corteBono(db, 'conductores');
  for (const f of results) {
    if (f.rol !== 'repartidor') continue;
    const zona = (JSON.parse(f.bono) as DatosBono).zona;
    let moneda = 'USD';
    if (zona) {
      moneda = monedas.get(zona) ?? (await paisDeZona(db, zona)).moneda;
      monedas.set(zona, moneda);
    }
    salida.set(f.id, leerBono(f.bono, moneda, corte));
  }
  return salida;
}

/** C-FLOTA-REGIMEN: ¿está en la flota de un Socio de Flota? (una lectura por su llave). */
async function enFlota(db: D1Database, conductorId: string): Promise<boolean> {
  const f = await db
    .prepare(`SELECT ${sqlEnFlota('?1')} AS si`)
    .bind(conductorId)
    .first<{ si: number }>();
  return Number(f?.si) === 1;
}
