import { nuevoId } from './cripto';
import { estadoCaptura } from './retirosPagoMovil';
import { tasaVigente } from './rutas/tasasReferencia';
import { ErrorDatos } from './validar';

/**
 * C-GERENTE-DOS-CAJAS (8 dic 2026, orden de Richard) — Venezuela (todo país que paga en su moneda).
 * El Gerente de Zona tiene DOS cajas, cada una en su moneda:
 *
 * 1. «Fondo para pagar (Bs.)»: los bolívares que Divoox le transfirió, tal cual, para pagarles las
 *    ganancias a los conductores. Cada pago resta los bolívares de esa ganancia (en dólares) a la tasa
 *    BCV del DÍA DEL PAGO (C-TASA-DEL-PAGO). Ejemplo de Richard: tenía 47.500, paga 7.000 y le quedan
 *    40.500. Aquí se guardan solo las cargas y devoluciones; lo pagado sale de los retiros por pago
 *    móvil que marcó pagados (su `pago_monto_local` y su `pago_tasa`) y de los cobros en efectivo en
 *    bolívares. Como en C-CAJA-GERENTE, solo resta un pago cuya captura cuadra (o que el equipo
 *    aprobó); los demás quedan «en revisión», a la vista.
 * 2. «Saldo para vender (USD)»: el fondo en dólares del libro de siempre (`agente_libro`, cuenta
 *    `fondo`). El dólar no se devalúa: se vende a la tasa del día.
 *
 * Nada aquí convierte el fondo en bolívares a dólares: se carga y se muestra en bolívares.
 */

export type MovimientoFondoBs = {
  id: string;
  fecha: string;
  tipo: 'carga' | 'devolucion' | 'pago_retiro' | 'pago_efectivo';
  /** Céntimos de bolívar: positivo entra, negativo sale. */
  bs: number;
  /** La ganancia del conductor en dólares (pagos) o los dólares enviados (carga en dólares). */
  usd: number | null;
  tasa: number | null;
  conductor: string | null;
  referencia: string;
  estado: 'coincide' | 'revisar' | 'no_coincide';
  conCaptura: boolean;
};

const referenciaVisible = (ref: string) => ref.split(':').slice(2).join(':');

/** El fondo en bolívares de un Gerente, con cada movimiento (lo más nuevo primero). Solo lee. */
export async function fondoBsDelGerente(db: D1Database, agenteId: string) {
  const [cargas, retiros, efectivo, ag] = await db.batch([
    db
      .prepare(
        `SELECT id, monto, concepto, referencia, captura, usd, tasa, creado_en
           FROM gerente_fondo_bs WHERE agente_id = ? ORDER BY creado_en DESC, id DESC`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT r.id, r.monto, r.pago_monto_local, r.pago_tasa, r.monto_captura, r.revision,
                r.referencia, r.pagado_en, u.nombre AS conductor
           FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
          WHERE r.agente_id = ? AND r.estado = 'pagado' AND r.pago_monto_local IS NOT NULL`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT c.id, c.monto, c.ref_monto, c.ref_tasa, c.pagado_en, u.nombre AS conductor
           FROM cobros_efectivo c JOIN usuarios u ON u.id = c.conductor_id
          WHERE c.agente_id = ? AND c.estado = 'pagado' AND c.paga_en = 'VES' AND c.ref_monto IS NOT NULL`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT a.aviso_fondo, z.pais FROM agentes a LEFT JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?`,
      )
      .bind(agenteId),
  ]);
  const movimientos: MovimientoFondoBs[] = [];
  for (const c of (cargas?.results ?? []) as {
    id: string;
    monto: number;
    concepto: 'carga' | 'devolucion';
    referencia: string;
    captura: string | null;
    usd: number | null;
    tasa: number | null;
    creado_en: string;
  }[])
    movimientos.push({
      id: c.id,
      fecha: c.creado_en,
      tipo: c.concepto,
      bs: Number(c.monto),
      usd: c.usd == null ? null : Number(c.usd),
      tasa: c.tasa == null ? null : Number(c.tasa),
      conductor: null,
      referencia: referenciaVisible(c.referencia),
      estado: 'coincide',
      conCaptura: Boolean(c.captura),
    });
  for (const r of (retiros?.results ?? []) as {
    id: string;
    monto: number;
    pago_monto_local: number;
    pago_tasa: number | null;
    monto_captura: number | null;
    revision: string | null;
    referencia: string | null;
    pagado_en: string;
    conductor: string;
  }[])
    movimientos.push({
      id: r.id,
      fecha: r.pagado_en,
      tipo: 'pago_retiro',
      bs: -Number(r.pago_monto_local),
      usd: Number(r.monto),
      tasa: r.pago_tasa == null ? null : Number(r.pago_tasa),
      conductor: r.conductor,
      referencia: r.referencia ?? '',
      estado: estadoCaptura(r),
      conCaptura: true,
    });
  for (const c of (efectivo?.results ?? []) as {
    id: string;
    monto: number;
    ref_monto: number;
    ref_tasa: number | null;
    pagado_en: string;
    conductor: string;
  }[])
    movimientos.push({
      id: c.id,
      fecha: c.pagado_en,
      tipo: 'pago_efectivo',
      bs: -Number(c.ref_monto),
      usd: Number(c.monto),
      tasa: c.ref_tasa == null ? null : Number(c.ref_tasa),
      conductor: c.conductor,
      referencia: '',
      // Lo confirma el conductor con su código: siempre vale.
      estado: 'coincide',
      conCaptura: false,
    });
  // Lo más nuevo primero; en el mismo segundo, el pago va después de la carga que lo hizo posible.
  const orden = (m: MovimientoFondoBs) => (m.tipo === 'carga' || m.tipo === 'devolucion' ? 1 : 0);
  movimientos.sort((x, y) =>
    x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : orden(x) - orden(y),
  );
  const suma = (f: (m: MovimientoFondoBs) => boolean) =>
    movimientos.filter(f).reduce((a, m) => a + m.bs, 0);
  const cargado = suma((m) => m.tipo === 'carga' || m.tipo === 'devolucion');
  const pagado = -suma((m) => m.bs < 0 && m.tipo !== 'devolucion' && m.estado === 'coincide');
  const enRevision = -suma((m) => m.bs < 0 && m.tipo !== 'devolucion' && m.estado === 'revisar');
  const disponible = cargado - pagado;
  // Fondo bajo: el umbral del Gerente (en dólares) pasado a bolívares con la tasa de hoy.
  const a = (ag?.results?.[0] ?? null) as {
    aviso_fondo: number | null;
    pais: string | null;
  } | null;
  const t = a?.pais ? await tasaVigente(db, a.pais) : null;
  const umbral = t && a?.aviso_fondo != null ? Math.round(Number(a.aviso_fondo) * t.tasa) : null;
  return {
    moneda: 'VES' as const,
    cargado,
    pagado,
    enRevision,
    disponible,
    umbral,
    bajo: cargado > 0 && umbral != null && disponible <= umbral,
    tasaHoy: t ? { tasa: t.tasa, fecha: t.fecha } : null,
    movimientos,
  };
}
export type FondoBs = Awaited<ReturnType<typeof fondoBsDelGerente>>;

/** El máximo de una anotación en bolívares (céntimos): diez mil millones de bolívares. */
export const ANOTACION_BS_MAXIMA = 1_000_000_000_000;

/**
 * Anotar una carga (o devolución) en bolívares. El comprobante no se repite para el mismo Gerente;
 * una devolución nunca deja el fondo en negativo; la carga lleva su captura.
 */
export async function anotarFondoBs(
  db: D1Database,
  p: {
    agenteId: string;
    concepto: 'carga' | 'devolucion';
    bolivares: number;
    comprobante: string;
    motivo: string;
    autorId: string;
    captura: string | null;
    usd?: number | null;
    tasa?: number | null;
  },
) {
  if (!Number.isSafeInteger(p.bolivares) || p.bolivares <= 0 || p.bolivares > ANOTACION_BS_MAXIMA)
    throw new ErrorDatos('El monto en bolívares no es válido.', 'bolivares', 400);
  const comprobante = p.comprobante.toUpperCase().replace(/\s+/g, '');
  if (comprobante.length < 3)
    throw new ErrorDatos('Escribe el número del comprobante.', 'comprobante', 422);
  if (p.concepto === 'carga' && !p.captura)
    throw new ErrorDatos(
      'Sube la captura del pago que le hiciste al Gerente. Sin captura no se anota.',
      'captura',
      422,
    );
  const ag = await db.prepare('SELECT id FROM agentes WHERE id = ?').bind(p.agenteId).first();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  if (p.concepto === 'devolucion') {
    const f = await fondoBsDelGerente(db, p.agenteId);
    if (p.bolivares > f.disponible)
      throw new ErrorDatos(
        'El Gerente de Zona no tiene tanto fondo en bolívares.',
        'bolivares',
        409,
      );
  }
  const referencia = `fondo-bs:${p.agenteId}:${comprobante}`;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO gerente_fondo_bs (id, agente_id, monto, concepto, referencia, captura, usd, tasa, motivo, autor_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      nuevoId(),
      p.agenteId,
      p.concepto === 'carga' ? p.bolivares : -p.bolivares,
      p.concepto,
      referencia,
      p.captura,
      p.usd ?? null,
      p.tasa ?? null,
      p.motivo.trim().slice(0, 120),
      p.autorId,
    )
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos(
      'Ese comprobante ya se usó para este Gerente de Zona. Escribe el número del pago nuevo.',
      'comprobante',
      409,
    );
  return fondoBsDelGerente(db, p.agenteId);
}

/** ¿Ese comprobante ya está anotado en el fondo en bolívares de ese Gerente? */
export async function comprobanteBsUsado(db: D1Database, agenteId: string, comprobante: string) {
  const c = comprobante.toUpperCase().replace(/\s+/g, '');
  return Boolean(
    await db
      .prepare('SELECT 1 FROM gerente_fondo_bs WHERE referencia = ?')
      .bind(`fondo-bs:${agenteId}:${c}`)
      .first(),
  );
}

/** Céntimos de bolívar en palabras de dinero: «Bs 40.500,00». */
const bsTexto = (c: number) =>
  `Bs ${(c / 100).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Fondo bajo en bolívares: queda en la bandeja del equipo (una alerta por día y por Gerente). Se mira
 * después de cada pago a un conductor. Nunca frena el pago.
 */
export async function avisarFondoBsBajo(db: D1Database, agenteId: string) {
  const f = await fondoBsDelGerente(db, agenteId);
  if (!f.bajo) return false;
  await db
    .prepare(
      "INSERT OR IGNORE INTO agente_alertas (id, agente_id, tipo, objeto, dia, detalle) VALUES (?, ?, 'fondo_bajo', 'bs', date('now'), ?)",
    )
    .bind(nuevoId(), agenteId, `Le quedan ${bsTexto(f.disponible)} en el fondo para pagar.`)
    .run();
  return true;
}
