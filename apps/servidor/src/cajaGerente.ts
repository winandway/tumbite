import { equivalenteLocal } from '@tumbite/compartido';
import {
  type estadoCaptura as EstadoCapturaFn,
  esperadoDelPago,
  estadoCaptura,
  REVISION_REFERENCIA_REPETIDA,
  correosRevisorExtra,
  sqlRetiroQueGerentePuedePagar,
} from './retirosPagoMovil';
import { nuevoId } from './cripto';
import { zonaRealSql } from './cuentaPais';
import { bsTexto, fondoBsDelGerente } from './fondoBsGerente';
import { sqlRetirable } from './retirable';
import { tasaVigente } from './rutas/tasasReferencia';
import { ErrorDatos } from './validar';

/**
 * C-CAJA-GERENTE (8 dic 2026, Richard) — todos los países donde el Gerente paga retiros (hoy
 * Venezuela). Richard le manda bolívares por pago móvil al Gerente de Zona para que pague los retiros
 * de los conductores; el Gerente pagaba por fuera y después decía que no tenía dinero. La regla:
 * SOLO VALE LO QUE ESTÁ EN EL SISTEMA.
 *
 * La caja de un Gerente, en dólares (centavos):
 * - Enviado por Divoox: cada «Le transferí fondo» del libro (con su captura, sus bolívares y su tasa),
 *   más lo vendido que el equipo pasó a su fondo (compensación: es dinero de Divoox que ya tiene),
 *   menos lo que el Gerente devolvió.
 * - Pagado a conductores: SOLO los retiros que marcó pagados en el sistema con una captura cuyo monto
 *   cuadra con lo que había que transferir (o que el equipo revisó y aprobó), y los cobros en efectivo
 *   que pagó en el sistema con el código del conductor (los confirma el conductor; no llevan captura).
 * - En revisión: pagados cuya captura no cuadra (o sin monto declarado). No cuentan como pagados hasta
 *   que el equipo los mire. Los que el equipo marcó «no coincide» tampoco cuentan.
 * - Debe tener en la mano = enviado − pagado válido EN DÓLARES.
 *
 * C-CAJA-EN-MANO-UNA-CAJA (23 dic 2026, Gerencia): cada pago baja una sola caja, la suya. Lo pagado en
 * bolívares (retiros con `pago_monto_local` y cobros en efectivo en VES) ya baja el «Fondo para pagar
 * (Bs.)» (`fondoBsDelGerente`); antes además bajaba «en mano» en dólares (2 USD pagados en bolívares
 * bajaban el fondo de 5.000 a 3.118,46 Bs Y «en mano» de 50 a 48 USD). Ahora «en mano» resta solo lo
 * pagado en dólares. El total pagado válido se conserva, partido en sus dos cajas.
 *
 * Cada línea lleva su captura para abrirla. Es una lectura: nada aquí escribe en la base.
 */

type EstadoCaptura = ReturnType<typeof EstadoCapturaFn>;

/**
 * C-SALDO-VENDER-SIN-CAPTURA (9 dic 2026, Richard): la recarga del saldo para vender es digital y no
 * lleva comprobante ni captura. Su referencia empieza con este prefijo; la caja no la cuenta como un
 * envío al que le falta la captura.
 */
export const PREFIJO_RECARGA = 'RECARGA-';
export const esRecargaDirecta = (referenciaVisible: string) =>
  referenciaVisible.toUpperCase().startsWith(PREFIJO_RECARGA);

/** Horas que un retiro puede esperar mientras el Gerente tiene dinero de Divoox en la mano. */
export const HORAS_ALERTA_CAJA = 24;

export type LineaEnvio = {
  id: string;
  fecha: string;
  concepto: 'fondo' | 'devolucion_fondo' | 'compensacion';
  monto: number;
  bolivares: number | null;
  tasa: number | null;
  referencia: string;
  motivo: string;
  conCaptura: boolean;
  captura: string | null;
  /** C-SALDO-VENDER-SIN-CAPTURA: recarga directa de saldo digital (nunca lleva captura). */
  recargaDirecta: boolean;
};
export type LineaPago = {
  id: string;
  /** Retiro a su pago móvil (con captura) o cobro en efectivo con el código del conductor. */
  tipo: 'retiro' | 'efectivo';
  fecha: string;
  conductor: string;
  monto: number;
  moneda: string;
  esperado: number;
  monedaPago: 'VES' | 'USD';
  montoCaptura: number | null;
  referencia: string;
  estado: EstadoCaptura;
  /** C-REFERENCIA-UNICA-RETIRO: en revisión porque ese Gerente ya había usado esa referencia. */
  referenciaRepetida?: boolean;
  captura: string | null;
};

const referenciaVisible = (ref: string) => ref.split(':').slice(2).join(':');

export async function cajaDelGerente(db: D1Database, agenteId: string) {
  const ag = await db
    .prepare(
      `SELECT a.id, a.nombre, a.zona_id, z.nombre AS zona, z.pais FROM agentes a
         LEFT JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?`,
    )
    .bind(agenteId)
    .first<{
      id: string;
      nombre: string;
      zona_id: string;
      zona: string | null;
      pais: string | null;
    }>();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  const [libro, pagados, esperando, efectivo] = await db.batch([
    db
      .prepare(
        `SELECT id, monto, concepto, referencia, motivo, creado_en, captura, bolivares, tasa
           FROM agente_libro WHERE agente_id = ? AND cuenta = 'fondo'
            AND concepto IN ('fondo', 'devolucion_fondo', 'compensacion')
          ORDER BY creado_en DESC, id DESC`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT r.id, r.monto, r.moneda, r.pago_monto_local, r.monto_captura, r.revision, r.referencia,
                r.pagado_en, u.nombre AS conductor
           FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
          WHERE r.agente_id = ? AND r.estado = 'pagado'
          ORDER BY r.pagado_en DESC, r.id DESC`,
      )
      .bind(agenteId),
    db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS total, MIN(creado_en) AS desde
           FROM retiros_pago_movil WHERE zona_id = ? AND estado = 'pendiente'
            AND creado_en <= datetime('now', ?)`,
      )
      .bind(ag.zona_id, `-${HORAS_ALERTA_CAJA} hours`),
    db
      .prepare(
        `SELECT c.id, c.monto, c.moneda, c.paga_en, c.ref_monto, c.pagado_en, u.nombre AS conductor
           FROM cobros_efectivo c JOIN usuarios u ON u.id = c.conductor_id
          WHERE c.agente_id = ? AND c.estado = 'pagado'
          ORDER BY c.pagado_en DESC, c.id DESC`,
      )
      .bind(agenteId),
  ]);
  const envios: LineaEnvio[] = (
    (libro?.results ?? []) as {
      id: string;
      monto: number;
      concepto: 'fondo' | 'devolucion_fondo';
      referencia: string;
      motivo: string;
      creado_en: string;
      captura: string | null;
      bolivares: number | null;
      tasa: number | null;
    }[]
  ).map((l) => ({
    id: l.id,
    fecha: l.creado_en,
    concepto: l.concepto,
    monto: Number(l.monto),
    bolivares: l.bolivares == null ? null : Number(l.bolivares),
    tasa: l.tasa == null ? null : Number(l.tasa),
    referencia: referenciaVisible(l.referencia),
    motivo: l.motivo,
    conCaptura: Boolean(l.captura),
    captura: l.captura
      ? `/datos/admin/agentes/${agenteId}/captura/${l.captura.split('/').pop() ?? ''}`
      : null,
    recargaDirecta: l.concepto === 'fondo' && esRecargaDirecta(referenciaVisible(l.referencia)),
  }));
  const pagos: LineaPago[] = (
    (pagados?.results ?? []) as {
      id: string;
      monto: number;
      moneda: string;
      pago_monto_local: number | null;
      monto_captura: number | null;
      revision: string | null;
      referencia: string;
      pagado_en: string;
      conductor: string;
    }[]
  ).map((r) => ({
    id: r.id,
    tipo: 'retiro' as const,
    fecha: r.pagado_en,
    conductor: r.conductor,
    monto: Number(r.monto),
    moneda: r.moneda,
    esperado: esperadoDelPago(r),
    monedaPago: r.pago_monto_local == null ? 'USD' : 'VES',
    montoCaptura: r.monto_captura == null ? null : Number(r.monto_captura),
    referencia: r.referencia,
    estado: estadoCaptura(r),
    // C-REFERENCIA-UNICA-RETIRO: en revisión porque ese Gerente ya había usado esa referencia.
    referenciaRepetida: r.revision === REVISION_REFERENCIA_REPETIDA,
    captura: `/datos/admin/retiros-pago-movil/${r.id}/captura`,
  }));
  for (const c of (efectivo?.results ?? []) as {
    id: string;
    monto: number;
    moneda: string;
    paga_en: string;
    ref_monto: number | null;
    pagado_en: string;
    conductor: string;
  }[]) {
    const enBs = c.paga_en === 'VES' && c.ref_monto != null;
    pagos.push({
      id: c.id,
      tipo: 'efectivo',
      fecha: c.pagado_en,
      conductor: c.conductor,
      monto: Number(c.monto),
      moneda: c.moneda,
      esperado: enBs ? Number(c.ref_monto) : Number(c.monto),
      monedaPago: enBs ? 'VES' : 'USD',
      montoCaptura: null,
      referencia: '',
      estado: 'coincide',
      captura: null,
    });
  }
  pagos.sort((x, y) => (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0));
  const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const enviado = suma(envios.map((e) => e.monto));
  const validos = pagos.filter((p) => p.estado === 'coincide');
  const pagadoValido = suma(validos.map((p) => p.monto));
  // C-CAJA-EN-MANO-UNA-CAJA: cada pago, a su caja (los montos siguen en centavos de dólar).
  const pagadoValidoUsd = suma(validos.filter((p) => p.monedaPago === 'USD').map((p) => p.monto));
  const pagadoValidoDesdeFondoBs = pagadoValido - pagadoValidoUsd;
  const enRevision = suma(pagos.filter((p) => p.estado === 'revisar').map((p) => p.monto));
  const noCoincide = suma(pagos.filter((p) => p.estado === 'no_coincide').map((p) => p.monto));
  const e = (esperando?.results?.[0] ?? {}) as {
    n?: number;
    total?: number;
    desde?: string | null;
  };
  const enMano = enviado - pagadoValidoUsd;
  // C-GERENTE-DOS-CAJAS: el fondo para pagar conductores, en bolívares, y el saldo para vender, en dólares.
  const fondoBs = await fondoBsDelGerente(db, agenteId);
  const saldoVender = await db
    .prepare(
      "SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = 'fondo'",
    )
    .bind(agenteId)
    .first<{ s: number }>();
  const deuda = await deudaDeLaZona(db, ag.zona_id, fondoBs);
  // C-FALTA-FONDO-CIUDAD: en Venezuela, con tasa del día, los retiros se pagan SOLO del fondo en
  // bolívares (C-CAJA-SIN-NEGATIVO), aunque nunca se haya cargado. Ahí, los dólares para vender no
  // son «dinero en la mano» para pagar: la caja que cuenta es el fondo.
  const pagaDelFondoBs = fondoBs.cargado > 0 || (ag.pais === 'VE' && fondoBs.tasaHoy != null);
  return {
    agente: { id: ag.id, nombre: ag.nombre, zona: ag.zona ?? ag.zona_id, pais: ag.pais ?? '' },
    deuda,
    totales: {
      enviado,
      /** Todo lo pagado válido (las dos cajas), en su equivalente en dólares. */
      pagadoValido,
      /** Lo pagado en dólares: lo único que baja «en mano». */
      pagadoValidoUsd,
      /** Lo pagado desde el fondo en bolívares (en dólares): ya bajó el fondo en Bs., no «en mano». */
      pagadoValidoDesdeFondoBs,
      enRevision,
      noCoincide,
      enMano,
      enviosSinCaptura: envios.filter(
        (x) => x.concepto === 'fondo' && !x.conCaptura && !x.recargaDirecta,
      ).length,
    },
    esperando: {
      retiros: Number(e.n ?? 0),
      monto: Number(e.total ?? 0),
      desde: e.desde ?? null,
      horas: HORAS_ALERTA_CAJA,
    },
    /** Tiene dinero de Divoox en la mano y hay retiros de su zona esperando más de 24 horas. */
    // C-CAJA-EN-MANO-UNA-CAJA: se mira la caja con la que paga (con fondo en bolívares, ese fondo).
    alerta: (pagaDelFondoBs ? fondoBs.disponible > 0 : enMano > 0) && Number(e.n ?? 0) > 0,
    pagaDelFondoBs,
    envios,
    pagos,
    fondoBs,
    saldoVender: { disponible: Number(saldoVender?.s ?? 0), moneda: 'USD' as const },
  };
}
export type CajaGerente = Awaited<ReturnType<typeof cajaDelGerente>>;

/**
 * C-CAJA-SIN-NEGATIVO (9 dic 2026, Richard: «nos guiamos por lo que le entregamos a él, lo que él
 * subió con las capturas y lo que nosotros debemos»): lo que Divoox les debe a los conductores de la
 * zona del Gerente (lo que tienen en su billetera para retirar, más los retiros que esperan su pago),
 * frente al fondo en bolívares que le queda. Cuentas de prueba fuera. Solo lee.
 */
async function deudaDeLaZona(
  db: D1Database,
  zonaId: string,
  fondoBs: Awaited<ReturnType<typeof fondoBsDelGerente>>,
) {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, ${sqlRetirable('u.id')} AS saldo,
              (SELECT COALESCE(SUM(p.monto), 0) FROM retiros_pago_movil p
                WHERE p.conductor_id = u.id AND p.estado = 'pendiente') AS retiro,
              (SELECT COUNT(*) FROM retiros_pago_movil p
                WHERE p.conductor_id = u.id AND p.estado = 'pendiente') AS retiros
         FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
        WHERE (d.zona_id = ?1 OR u.zona_id = ?1) AND COALESCE(${zonaRealSql('d', 'u')}, d.zona_id) = ?1
          AND COALESCE(u.es_prueba, 0) = 0`,
    )
    .bind(zonaId)
    .all<{ id: string; nombre: string; saldo: number; retiro: number; retiros: number }>();
  const lista = results
    .map((r) => ({
      conductorId: r.id,
      nombre: r.nombre,
      enBilletera: Number(r.saldo),
      retiroPendiente: Number(r.retiro),
      total: Number(r.saldo) + Number(r.retiro),
    }))
    .filter((r) => r.total > 0)
    .sort((x, y) => y.total - x.total);
  const enBilleteras = lista.reduce((a, r) => a + r.enBilletera, 0);
  const montoRetiros = lista.reduce((a, r) => a + r.retiroPendiente, 0);
  const total = enBilleteras + montoRetiros;
  const tasa = fondoBs.tasaHoy?.tasa ?? null;
  const totalBs = tasa == null ? null : Math.round(total * tasa);
  return {
    /** Conductores con algo por cobrar (billetera o retiro esperando). */
    conductores: lista.length,
    enBilleteras,
    retirosPendientes: results.reduce((a, r) => a + Number(r.retiros), 0),
    montoRetiros,
    /** En centavos de dólar y, a la tasa de hoy, en céntimos de bolívar. */
    total,
    totalBs,
    tasa,
    fondoQueQueda: fondoBs.disponible,
    /** El fondo que le queda cubre lo que se debe en su zona (sin tasa no se sabe: null). */
    alcanza: totalBs == null ? null : fondoBs.disponible >= totalBs,
    lista: lista.slice(0, 200),
  };
}

/** Los Gerentes con dinero de Divoox en la mano y retiros esperando más de 24 horas (para el equipo). */
export async function alertasDeCaja(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT a.id FROM agentes a
         JOIN retiros_pago_movil r ON r.zona_id = a.zona_id AND r.estado = 'pendiente'
          AND r.creado_en <= datetime('now', ?)
        WHERE a.estado = 'activo'
          AND (EXISTS (SELECT 1 FROM agente_libro l WHERE l.agente_id = a.id AND l.concepto = 'fondo')
               OR EXISTS (SELECT 1 FROM gerente_fondo_bs b WHERE b.agente_id = a.id))`,
    )
    .bind(`-${HORAS_ALERTA_CAJA} hours`)
    .all<{ id: string }>();
  const cajas = await Promise.all(results.map((r) => cajaDelGerente(db, r.id)));
  return cajas
    .filter((c) => c.alerta)
    .map((c) => ({
      agenteId: c.agente.id,
      gerente: c.agente.nombre,
      zona: c.agente.zona,
      // C-GERENTE-DOS-CAJAS: con fondo en bolívares, lo que tiene en la mano se dice en bolívares.
      // C-FONDO-PROPIO-GERENTE: solo se llama «de Divoox» lo que envió Divoox; si todo lo que queda lo
      // puso el Gerente, la alerta sigue (los retiros esperan) y lo dice.
      enMano: c.pagaDelFondoBs ? c.fondoBs.deDivoox || c.fondoBs.disponible : c.totales.enMano,
      propio: c.pagaDelFondoBs && c.fondoBs.deDivoox === 0,
      moneda: c.pagaDelFondoBs ? 'VES' : 'USD',
      retiros: c.esperando.retiros,
      monto: c.esperando.monto,
      desde: c.esperando.desde,
    }));
}

/** Prefijo del objeto de la alerta «Falta cargar fondo en <ciudad>» (uno por ciudad). */
export const OBJETO_FALTA_FONDO = 'sin-fondo:';

/**
 * C-FALTA-FONDO-CIUDAD (23 dic 2026, Gerencia) — Venezuela (donde el Gerente paga de su fondo en
 * bolívares). Caso real: una ciudad con seis retiros esperando desde hacía días y un Gerente que
 * nunca tuvo carga en su fondo. El servidor no lo dejaba pagar (C-CAJA-SIN-NEGATIVO) y el aviso de
 * falta de fondo solo salía si él intentaba pagar. Ahora, cada hora, por ciudad: si hay retiros
 * esperando y el fondo de quien debe pagarlos no los cubre (también con cero cargas), el equipo ve
 * «Falta cargar fondo en <ciudad>: N retiros, X Bs, el más viejo de hace N horas» en la campana y en
 * «Para revisar». Una fila por día y por ciudad (la llave de `agente_alertas`): la de hoy reemplaza a
 * la de ayer (que se marca vista, con sus cifras viejas), y si se resolvió hoy y vuelve a faltar, se
 * reabre. Se marca vista sola apenas el fondo los cubre (o ya no hay retiros esperando). Es para el
 * equipo: no avisa al Gerente ni a los conductores. Solo cuentan los retiros que un Gerente puede
 * pagar (`sqlRetiroQueGerentePuedePagar`, la regla vive en retirosPagoMovil.ts). `extra`: la lista de
 * `correosRevisorExtra`. Sin falta de fondo, solo lee.
 */
export async function avisarRetirosSinFondo(db: D1Database, extra = '[]') {
  const tasa = await tasaVigente(db, 'VE');
  const { results } = tasa
    ? await db
        .prepare(
          `SELECT r.zona_id, z.nombre AS ciudad, COUNT(*) AS n, COALESCE(SUM(r.monto), 0) AS usd,
                  MAX(CAST((julianday('now') - julianday(r.creado_en)) * 24 AS INTEGER)) AS horas,
                  (SELECT a.id FROM agentes a WHERE a.zona_id = r.zona_id AND a.estado = 'activo'
                    ORDER BY (a.usuario_id IS NULL), a.creado_en LIMIT 1) AS agente_id
             FROM retiros_pago_movil r JOIN zonas z ON z.id = r.zona_id
             JOIN usuarios u ON u.id = r.conductor_id
            WHERE r.estado = 'pendiente' AND z.pais = 'VE' AND r.moneda = 'USD'
              AND ${sqlRetiroQueGerentePuedePagar('?1')}
            GROUP BY r.zona_id, z.nombre`,
        )
        .bind(extra)
        .all<{
          zona_id: string;
          ciudad: string;
          n: number;
          usd: number;
          horas: number;
          agente_id: string | null;
        }>()
    : { results: [] };
  /** Ciudad que no alcanza → el Gerente que debe pagarla (su alerta es la que vale). */
  const faltan = new Map<string, string>();
  let avisos = 0;
  for (const z of results) {
    if (!z.agente_id) continue;
    const totalBs = equivalenteLocal(Number(z.usd), tasa!.tasa);
    const fondo = await fondoBsDelGerente(db, z.agente_id);
    if (fondo.disponible >= totalBs) continue;
    faltan.set(z.zona_id, z.agente_id);
    const n = Number(z.n);
    const horas = Number(z.horas);
    const detalle = `Falta cargar fondo en ${z.ciudad}: ${n === 1 ? '1 retiro' : `${n} retiros`}, ${bsTexto(totalBs)}, el más viejo de hace ${horas === 1 ? '1 hora' : `${horas} horas`}.`;
    const r = await db
      .prepare(
        "INSERT OR IGNORE INTO agente_alertas (id, agente_id, tipo, objeto, dia, detalle) VALUES (?, ?, 'fondo_bajo', ?, date('now'), ?)",
      )
      .bind(nuevoId(), z.agente_id, `${OBJETO_FALTA_FONDO}${z.zona_id}`, detalle.slice(0, 200))
      .run();
    if (r.meta.changes) avisos++;
    else {
      // Se resolvió sola hoy y volvió a faltar: se reabre con las cifras de ahora. Una que marcó vista
      // una persona del equipo no se reabre hasta mañana.
      const re = await db
        .prepare(
          `UPDATE agente_alertas SET vista_en = NULL, vista_por = NULL, detalle = ?
            WHERE agente_id = ? AND tipo = 'fondo_bajo' AND objeto = ? AND dia = date('now')
              AND vista_por = 'sistema'`,
        )
        .bind(detalle.slice(0, 200), z.agente_id, `${OBJETO_FALTA_FONDO}${z.zona_id}`)
        .run();
      if (re.meta.changes) avisos++;
    }
  }
  // Se marcan vistas solas: las de ciudades ya cubiertas (o sin retiros esperando), las de días
  // anteriores (la de hoy las reemplaza) y las de un Gerente que ya no es quien paga esa ciudad.
  const { results: abiertas } = await db
    .prepare(
      `SELECT id, objeto, agente_id, dia < date('now') AS vieja FROM agente_alertas
        WHERE vista_en IS NULL AND tipo = 'fondo_bajo' AND objeto LIKE '${OBJETO_FALTA_FONDO}%'`,
    )
    .all<{ id: string; objeto: string; agente_id: string; vieja: number }>();
  const resueltas = abiertas.filter(
    (a) =>
      faltan.get(a.objeto.slice(OBJETO_FALTA_FONDO.length)) !== a.agente_id ||
      Number(a.vieja) === 1,
  );
  if (resueltas.length)
    await db.batch(
      resueltas.map((a) =>
        db
          .prepare(
            "UPDATE agente_alertas SET vista_en = datetime('now'), vista_por = 'sistema' WHERE id = ? AND vista_en IS NULL",
          )
          .bind(a.id),
      ),
    );
  return { avisos, resueltas: resueltas.length };
}

export const TAREA_FALTA_FONDO_CIUDAD = {
  nombre: 'falta_fondo_ciudad',
  critica: false,
  cada: 'hora' as const,
  // Una alerta por ciudad y por día, más las que se marcan vistas.
  escriturasEsperadas: 40,
  correr: (env: Parameters<typeof correosRevisorExtra>[0], db: D1Database) =>
    avisarRetirosSinFondo(db, correosRevisorExtra(env)),
};

/** Lo que ve el propio Gerente: el dinero de Divoox que tiene en la mano (sin el detalle del equipo). */
export async function enManoDelGerente(db: D1Database, agenteId: string) {
  const c = await cajaDelGerente(db, agenteId);
  return {
    enMano: c.totales.enMano,
    enRevision: c.pagos.filter((p) => p.estado !== 'coincide').length,
    // C-GERENTE-DOS-CAJAS: su fondo para pagar en bolívares, con sus últimos 30 movimientos.
    fondoBs: {
      disponible: c.fondoBs.disponible,
      cargado: c.fondoBs.cargado,
      enRevision: c.fondoBs.enRevision,
      bajo: c.fondoBs.bajo,
      propio: c.fondoBs.propio,
      // El nombre de quien lo anotó y su nota son del equipo: el Gerente no los ve.
      movimientos: c.fondoBs.movimientos
        .slice(0, 30)
        .map((m) => ({ ...m, autor: undefined, motivo: undefined })),
    },
  };
}

const celda = (x: string | number | null) => {
  const s = x == null ? '' : String(x);
  // Sin fórmulas al abrirlo en una hoja de cálculo.
  const seguro = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};
const dinero = (c: number | null) => (c == null ? '' : (c / 100).toFixed(2));

/** La caja para descargar (CSV): los totales arriba y cada línea con su enlace a la captura. */
export function cajaEnCsv(c: CajaGerente, origen: string) {
  const filas: (string | number | null)[][] = [
    ['Caja del Gerente de Zona', c.agente.nombre, c.agente.zona],
    ['Enviado por Divoox (USD)', dinero(c.totales.enviado)],
    // C-CAJA-EN-MANO-UNA-CAJA: cada pago en su caja; las dos líneas suman el total de antes.
    ['Pagado a conductores en dólares, válido (USD)', dinero(c.totales.pagadoValidoUsd)],
    [
      'Pagado a conductores desde el fondo en bolívares, válido (equivalente en USD)',
      dinero(c.totales.pagadoValidoDesdeFondoBs),
    ],
    ['Pagos en revisión (USD)', dinero(c.totales.enRevision)],
    ['Pagos que no coinciden (USD)', dinero(c.totales.noCoincide)],
    ['Debe tener en la mano (USD)', dinero(c.totales.enMano)],
    [],
    ['Tipo', 'Fecha', 'Quién', 'USD', 'Bolívares', 'Tasa', 'Referencia', 'Estado', 'Captura'],
    ...c.envios.map((e) => [
      e.concepto === 'fondo'
        ? 'Enviado por Divoox'
        : e.concepto === 'compensacion'
          ? 'Compensado de lo vendido'
          : 'Devuelto a Divoox',
      e.fecha,
      c.agente.nombre,
      dinero(e.monto),
      dinero(e.bolivares),
      e.tasa,
      e.referencia,
      e.recargaDirecta ? 'Recarga directa' : e.conCaptura ? 'Con captura' : 'Falta captura',
      e.captura ? `${origen}${e.captura}` : '',
    ]),
    ...c.pagos.map((p) => [
      p.tipo === 'retiro' ? 'Retiro pagado por pago móvil' : 'Cobro en efectivo con código',
      p.fecha,
      p.conductor,
      dinero(p.monto),
      // El cobro en efectivo en bolívares no lleva captura: sus bolívares son los que salieron del fondo.
      p.monedaPago === 'VES' ? dinero(p.tipo === 'efectivo' ? p.esperado : p.montoCaptura) : '',
      '',
      p.referencia,
      p.estado === 'coincide' ? 'Válido' : p.estado === 'revisar' ? 'En revisión' : 'No coincide',
      p.captura ? `${origen}${p.captura}` : '',
    ]),
  ];
  return `${filas.map((f) => f.map(celda).join(',')).join('\n')}\n`;
}
