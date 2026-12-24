import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { REVISION_REFERENCIA_REPETIDA, estadoCaptura } from './retirosPagoMovil';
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

/**
 * C-FONDO-PROPIO-GERENTE (23 dic 2026, orden de Richard) — Venezuela, SOLO las ciudades de esta lista.
 * En Valencia, por contrato, los bolívares para pagar a los conductores los pone el propio Gerente
 * desde su cuenta: no hay pago de Divoox ni captura que subir. El equipo anota ese fondo con monto y
 * nota. Se reconoce por su clave `PROPIO-…` y por no llevar captura (sin columna nueva, como la
 * `RECARGA-…` del saldo para vender). Nunca es dinero que envió Divoox. Agregar una ciudad necesita la
 * orden de Richard: en las demás, la captura es la única prueba de que Divoox pagó.
 */
export const ZONAS_FONDO_PROPIO: readonly string[] = ['VE-CAR-VALENCIA'];
export const PREFIJO_FONDO_PROPIO = 'PROPIO-';
const claveLimpia = (comprobante: string) => comprobante.toUpperCase().replace(/\s+/g, '');
export const esClaveFondoPropio = (comprobante: string) =>
  claveLimpia(comprobante).startsWith(PREFIJO_FONDO_PROPIO);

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
  /** C-REFERENCIA-UNICA-RETIRO: en revisión, pero resta del fondo (el Gerente confirmó que pagó). */
  restaDelFondo?: boolean;
  conCaptura: boolean;
  /** C-FONDO-PROPIO-GERENTE: esta carga la puso el Gerente de su cuenta; Divoox no envió nada. */
  propio?: boolean;
  /** Quién del equipo anotó la carga o la devolución, y su nota (solo para el equipo). */
  autor?: string | null;
  motivo?: string;
};

const referenciaVisible = (ref: string) => ref.split(':').slice(2).join(':');

/** El fondo en bolívares de un Gerente, con cada movimiento (lo más nuevo primero). Solo lee. */
export async function fondoBsDelGerente(db: D1Database, agenteId: string) {
  const [filasCarga, retiros, efectivo, ag] = await db.batch([
    db
      .prepare(
        `SELECT f.id, f.monto, f.concepto, f.referencia, f.captura, f.usd, f.tasa, f.creado_en,
                f.motivo, u.nombre AS autor
           FROM gerente_fondo_bs f LEFT JOIN usuarios u ON u.id = f.autor_id
          WHERE f.agente_id = ? ORDER BY f.creado_en DESC, f.id DESC`,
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
        `SELECT a.aviso_fondo, a.aviso_fondo_bs, z.pais, ${sqlDeDivoox('?1')} AS de_divoox
           FROM agentes a LEFT JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?1`,
      )
      .bind(agenteId),
  ]);
  const movimientos: MovimientoFondoBs[] = [];
  for (const c of (filasCarga?.results ?? []) as {
    id: string;
    monto: number;
    concepto: 'carga' | 'devolucion';
    referencia: string;
    captura: string | null;
    usd: number | null;
    tasa: number | null;
    creado_en: string;
    motivo: string;
    autor: string | null;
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
      propio:
        c.concepto === 'carga' && !c.captura && esClaveFondoPropio(referenciaVisible(c.referencia)),
      autor: c.autor,
      motivo: c.motivo,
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
      // C-REFERENCIA-UNICA-RETIRO: confirmado por el Gerente; resta del fondo mientras se revisa.
      restaDelFondo: r.revision === REVISION_REFERENCIA_REPETIDA,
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
  const resta = (m: MovimientoFondoBs) => m.estado === 'coincide' || m.restaDelFondo === true;
  const pagado = -suma((m) => m.bs < 0 && m.tipo !== 'devolucion' && resta(m));
  const enRevision = -suma(
    (m) => m.bs < 0 && m.tipo !== 'devolucion' && m.estado === 'revisar' && !resta(m),
  );
  const disponible = cargado - pagado;
  // C-FONDO-PROPIO-GERENTE: lo que puso el Gerente va aparte de lo que envió Divoox. Los pagos bajan
  // primero el dinero de Divoox: lo que queda «de Divoox» nunca incluye el del Gerente, y es lo único
  // que se le puede devolver a Divoox.
  const cargas = movimientos.filter((m) => m.tipo === 'carga');
  const cargadoPropio = suma((m) => m.propio === true);
  // Fondo bajo: el umbral en bolívares que puso el equipo (C-CAJA-SIN-NEGATIVO); sin él, el de
  // dólares pasado a bolívares con la tasa de hoy.
  const a = (ag?.results?.[0] ?? null) as {
    aviso_fondo: number | null;
    aviso_fondo_bs: number | null;
    pais: string | null;
    de_divoox: number;
  } | null;
  const t = a?.pais ? await tasaVigente(db, a.pais) : null;
  const umbral =
    a?.aviso_fondo_bs != null
      ? Number(a.aviso_fondo_bs)
      : t && a?.aviso_fondo != null
        ? Math.round(Number(a.aviso_fondo) * t.tasa)
        : null;
  return {
    moneda: 'VES' as const,
    cargado,
    /** De lo cargado, lo que puso el Gerente de su cuenta (el resto lo envió Divoox). */
    cargadoPropio,
    /** De lo disponible, lo que es dinero de Divoox. */
    deDivoox: Number(a?.de_divoox ?? 0),
    /** Hoy el fondo lo pone el Gerente: su última carga fue de su cuenta. */
    propio: cargas[0]?.propio === true,
    pagado,
    enRevision,
    disponible,
    umbral,
    /** El umbral lo puso el equipo en bolívares (no sale del de dólares). */
    umbralEnBs: a?.aviso_fondo_bs != null,
    bajo: cargado > 0 && umbral != null && disponible <= umbral,
    tasaHoy: t ? { tasa: t.tasa, fecha: t.fecha } : null,
    movimientos,
  };
}
export type FondoBs = Awaited<ReturnType<typeof fondoBsDelGerente>>;

// Ambos saldos descuentan exactamente los mismos pagos, también durante una revisión.
const sqlRetiroQueResta = (
  agente: string,
) => `rp.agente_id = ${agente} AND rp.estado = 'pagado' AND rp.pago_monto_local IS NOT NULL
  AND (rp.revision IN ('ok', '${REVISION_REFERENCIA_REPETIDA}') OR (rp.revision IS NULL AND rp.monto_captura > 0
    AND ABS(rp.monto_captura - rp.pago_monto_local) <= MAX(100, ROUND(rp.pago_monto_local * 0.005))))`;
const sqlEfectivoQueResta = (agente: string) =>
  `ce.agente_id = ${agente} AND ce.estado = 'pagado' AND ce.paga_en = 'VES' AND ce.ref_monto IS NOT NULL`;

/**
 * C-FONDO-PROPIO-GERENTE: el pago agota primero lo de Divoox que había EN ESE MOMENTO.
 * Al recorrer hacia atrás, la mayor suma acumulada sin aportes propios equivale a poner
 * ese saldo en cero cada vez que se agotó. En el mismo segundo, las salidas se leen primero.
 * Nunca se devuelve más que el disponible total. El panel y el INSERT usan la misma cuenta.
 */
const sqlDeDivoox = (agente: string) => `(
  SELECT MAX(0, MIN(COALESCE(SUM(monto), 0), COALESCE(MAX(acumulado), 0)))
    FROM (
      SELECT monto, SUM(divoox) OVER (ORDER BY fecha DESC, monto ASC) AS acumulado
        FROM (
          SELECT fb.creado_en AS fecha, fb.monto,
                 CASE WHEN fb.concepto = 'carga' AND COALESCE(fb.captura, '') = ''
                        AND instr(fb.referencia, 'fondo-bs:' || fb.agente_id || ':${PREFIJO_FONDO_PROPIO}') = 1
                      THEN 0 ELSE fb.monto END AS divoox
            FROM gerente_fondo_bs fb WHERE fb.agente_id = ${agente}
          UNION ALL
          SELECT rp.pagado_en, -rp.pago_monto_local, -rp.pago_monto_local
            FROM retiros_pago_movil rp WHERE ${sqlRetiroQueResta(agente)}
          UNION ALL
          SELECT ce.pagado_en, -ce.ref_monto, -ce.ref_monto
            FROM cobros_efectivo ce WHERE ${sqlEfectivoQueResta(agente)}
        )
    ))`;

/**
 * C-CAJA-SIN-NEGATIVO (9 dic 2026): el mismo «disponible» de `fondoBsDelGerente`, en SQL, para ponerlo
 * DENTRO de la sentencia que marca un pago (dos toques a la vez no pagan dos veces con el mismo
 * fondo). Cuenta igual: las cargas y devoluciones, menos los retiros pagados cuya captura cuadra (o
 * que el equipo aprobó) y los cobros en efectivo en bolívares. `agente` es el parámetro SQL (`?1`).
 * C-REFERENCIA-UNICA-RETIRO: el pagado con una referencia repetida que el Gerente confirmó también
 * resta mientras el equipo lo revisa (el dinero salió del fondo); si el equipo dice «no coincide», vuelve.
 */
export const sqlFondoBsDisponible = (agente: string) => `(
  (SELECT COALESCE(SUM(fb.monto), 0) FROM gerente_fondo_bs fb WHERE fb.agente_id = ${agente})
  - (SELECT COALESCE(SUM(rp.pago_monto_local), 0) FROM retiros_pago_movil rp WHERE ${sqlRetiroQueResta(agente)})
  - (SELECT COALESCE(SUM(ce.ref_monto), 0) FROM cobros_efectivo ce WHERE ${sqlEfectivoQueResta(agente)}))`;

/**
 * C-CAJA-SIN-NEGATIVO: un pago que el Gerente no pudo marcar porque su fondo no alcanza (o porque su
 * fondo está en otra moneda). Queda en la campana del equipo (una vez por pago y por día) y le llega
 * al Gerente a su celular. Nunca mueve dinero.
 */
export async function avisarFaltaFondo(
  env: Env,
  db: D1Database,
  agenteId: string,
  objeto: string,
  detalle: { es: string; en: string },
) {
  const r = await db
    .prepare(
      "INSERT OR IGNORE INTO agente_alertas (id, agente_id, tipo, objeto, dia, detalle) VALUES (?, ?, 'fondo_bajo', ?, date('now'), ?)",
    )
    .bind(nuevoId(), agenteId, objeto, detalle.es)
    .run();
  if (!r.meta.changes) return false;
  const g = await db
    .prepare('SELECT usuario_id FROM agentes WHERE id = ?')
    .bind(agenteId)
    .first<{ usuario_id: string | null }>();
  if (g?.usuario_id)
    await notificar(env, db, g.usuario_id, (i) =>
      i === 'es'
        ? { titulo: 'Falta fondo para pagar', cuerpo: detalle.es, canal: 'dinero' }
        : { titulo: 'Not enough float to pay', cuerpo: detalle.en, canal: 'dinero' },
    ).catch((e: unknown) => console.error('caja: aviso de falta de fondo al Gerente', e));
  return true;
}

/** El máximo de una anotación en bolívares (céntimos): diez mil millones de bolívares. */
export const ANOTACION_BS_MAXIMA = 1_000_000_000_000;

/** La imagen y los datos validados de la carga propia que se conservan en auditoría. */
export type ConstanciaFondo = { archivo: string; datos: object };

// El gerente (?2) y la imagen (?11) se comprueban dentro del INSERT, también al pedir firma.
// La auditoría del mismo lote es el vínculo exclusivo. Un intento fallido no reserva la foto.
export const sqlConstanciaLibre = `NOT EXISTS (
  SELECT 1 FROM auditoria_admin
   WHERE objeto = 'agente:' || ?2 AND accion IN ('agente.fondo_bs.fondo', 'agente.fondo_bs.pedir_firma')
     AND json_valid(despues_json) AND json_extract(despues_json, '$.constancia') = ?11)`;

/** Tras el INSERT, solo el id recién creado puede originar la auditoría. Un duplicado no cambia nada. */
export function auditarConstancia(db: D1Database, id: string, datos: object, esperaFirma: boolean) {
  const tabla = esperaFirma ? 'agente_fondos_por_firmar' : 'gerente_fondo_bs';
  const autor = esperaFirma ? 'pedido_por' : 'autor_id';
  const detalle = esperaFirma
    ? '?2'
    : `json_set(?2, '$.disponible', ${sqlFondoBsDisponible('n.agente_id')})`;
  return db
    .prepare(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json)
     SELECT n.${autor}, ?1, 'agente:' || n.agente_id, ${detalle}
       FROM ${tabla} n WHERE n.id = ?3`,
    )
    .bind(
      esperaFirma ? 'agente.fondo_bs.pedir_firma' : 'agente.fondo_bs.fondo',
      JSON.stringify(
        esperaFirma ? { ...datos, esperaFirma, fondo: id } : { ...datos, movimiento: id },
      ),
      id,
    );
}

/**
 * Anotar una carga (o devolución) en bolívares. El comprobante no se repite para el mismo Gerente;
 * una devolución nunca deja el fondo en negativo; la carga lleva su captura. C-FONDO-PROPIO-GERENTE:
 * con `propio`, el dinero lo puso el Gerente: sin captura, con su clave y su nota, solo en su ciudad.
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
    propio?: boolean;
    constancia?: ConstanciaFondo;
    /** Solo al aprobar una solicitud de fondo propio con constancia ya vinculada. */
    firmaConConstancia?: string;
    usd?: number | null;
    tasa?: number | null;
  },
) {
  if (!Number.isSafeInteger(p.bolivares) || p.bolivares <= 0 || p.bolivares > ANOTACION_BS_MAXIMA)
    throw new ErrorDatos('El monto en bolívares no es válido.', 'bolivares', 400);
  const comprobante = claveLimpia(p.comprobante);
  const propio = p.propio === true;
  if (propio && (p.concepto !== 'carga' || p.captura || !p.motivo.trim()))
    throw new ErrorDatos(
      'El fondo propio del Gerente solo se carga, con su nota y sin captura.',
      'origen',
      400,
    );
  if (propio !== esClaveFondoPropio(comprobante))
    throw new ErrorDatos(
      'Ese número de comprobante no sirve para esta carga. Escribe el del pago.',
      'comprobante',
      400,
    );
  if (comprobante.length < 3)
    throw new ErrorDatos('Escribe el número del comprobante.', 'comprobante', 422);
  if (p.concepto === 'carga' && !p.captura && !propio)
    throw new ErrorDatos(
      'Sube la captura del pago que le hiciste al Gerente. Sin captura no se anota.',
      'captura',
      422,
    );
  const ag = await db
    .prepare('SELECT id, zona_id FROM agentes WHERE id = ?')
    .bind(p.agenteId)
    .first<{ id: string; zona_id: string }>();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  if (propio && !ZONAS_FONDO_PROPIO.includes(ag.zona_id))
    throw new ErrorDatos(
      'En esa ciudad los bolívares los transfiere Divoox. Sube la captura del pago.',
      'origen',
      403,
    );
  const referencia = `fondo-bs:${p.agenteId}:${comprobante}`;
  const id = nuevoId();
  if ((p.constancia || p.firmaConConstancia) && !propio)
    throw new ErrorDatos('La constancia solo corresponde al fondo propio.', 'constancia', 400);
  // Una devolución lleva monto negativo (?3). El límite se comprueba en la misma escritura,
  // aunque dos solicitudes con comprobantes distintos lleguen simultáneamente.
  let condicion = p.concepto === 'devolucion' ? `WHERE ${sqlDeDivoox('?2')} >= -?3` : '';
  if (p.firmaConConstancia) {
    condicion = `WHERE EXISTS (SELECT 1 FROM agente_fondos_por_firmar
      WHERE id = ?11 AND agente_id = ?2 AND bolivares = ?3 AND 'fondo-bs:' || agente_id || ':' || comprobante = ?5
        AND estado = 'pendiente' AND pedido_por <> ?10 AND caja = 'pagar' AND captura IS NULL)`;
  } else if (propio) {
    condicion = `WHERE NOT EXISTS (SELECT 1 FROM agente_fondos_por_firmar
      WHERE agente_id = ?2 AND 'fondo-bs:' || agente_id || ':' || comprobante = ?5
        AND estado = 'pendiente' AND caja = 'pagar')`;
    if (p.constancia) condicion += ` AND ${sqlConstanciaLibre}`;
  }
  const insertar = db
    .prepare(
      `INSERT OR IGNORE INTO gerente_fondo_bs (id, agente_id, monto, concepto, referencia, captura, usd, tasa, motivo, autor_id)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 ${condicion}`,
    )
    .bind(
      id,
      p.agenteId,
      p.concepto === 'carga' ? p.bolivares : -p.bolivares,
      p.concepto,
      referencia,
      p.captura,
      p.usd ?? null,
      p.tasa ?? null,
      p.motivo.trim().slice(0, 120),
      p.autorId,
      ...(p.constancia ? [p.constancia.archivo] : []),
      ...(p.firmaConConstancia ? [p.firmaConConstancia] : []),
    );
  const lote = [insertar];
  if (p.constancia) lote.push(auditarConstancia(db, id, p.constancia.datos, false));
  if (p.firmaConConstancia) {
    // Sin el nuevo id del asiento no se consume ni se audita la firma de este intento.
    lote.push(
      db
        .prepare(
          `UPDATE agente_fondos_por_firmar SET estado = 'firmado', firmado_por = ?, firmado_en = datetime('now')
                   WHERE id = ? AND EXISTS (SELECT 1 FROM gerente_fondo_bs WHERE id = ?)`,
        )
        .bind(p.autorId, p.firmaConConstancia, id),
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json)
         SELECT ?1, 'agente.fondo.firmar', 'fondo:' || ?2,
                json_object('fondoBs', ${sqlFondoBsDisponible('?3')}, 'origen', 'propio', 'movimiento', ?4)
          WHERE EXISTS (SELECT 1 FROM gerente_fondo_bs WHERE id = ?4)`,
        )
        .bind(p.autorId, p.firmaConConstancia, p.agenteId, id),
    );
  }
  const r = lote.length > 1 ? (await db.batch(lote))[0] : await insertar.run();
  if (!r?.meta.changes) {
    if (p.constancia && !(await comprobanteBsUsado(db, p.agenteId, comprobante)))
      throw new ErrorDatos(
        'Esa constancia o el comprobante ya corresponde a otra carga.',
        'constancia',
        409,
      );
    if (p.concepto === 'carga' || (await comprobanteBsUsado(db, p.agenteId, comprobante)))
      throw comprobanteRepetido(propio);
    // Esta lectura solo explica el rechazo. Nunca autoriza la devolución.
    const f = await fondoBsDelGerente(db, p.agenteId);
    throw new ErrorDatos(
      p.bolivares > f.disponible
        ? 'El Gerente de Zona no tiene tanto fondo en bolívares.'
        : 'Una devolución a Divoox no puede salir del fondo propio del Gerente.',
      'bolivares',
      409,
    );
  }
  return fondoBsDelGerente(db, p.agenteId);
}

/** El mismo comprobante (o la misma carga propia, por un doble toque) no se anota dos veces. */
export const comprobanteRepetido = (propio: boolean) =>
  new ErrorDatos(
    propio
      ? 'Esa carga ya quedó anotada. Mira el historial antes de repetirla.'
      : 'Ese comprobante ya se usó para este Gerente de Zona. Escribe el número del pago nuevo.',
    'comprobante',
    409,
  );

/** ¿Ese comprobante ya está anotado en el fondo en bolívares de ese Gerente? */
export async function comprobanteBsUsado(db: D1Database, agenteId: string, comprobante: string) {
  const c = claveLimpia(comprobante);
  return Boolean(
    await db
      .prepare('SELECT 1 FROM gerente_fondo_bs WHERE referencia = ?')
      .bind(`fondo-bs:${agenteId}:${c}`)
      .first(),
  );
}

/** Céntimos de bolívar en palabras de dinero: «Bs 40.500,00». */
export const bsTexto = (c: number) =>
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
