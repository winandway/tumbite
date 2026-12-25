import { nombrePropio, telefonoCanonico } from '@tumbite/compartido';
import {
  type Agente,
  TOPES_AGENTE,
  anotarAccion,
  ciudadAgentes,
  numeroRecibo,
  numeroReciboVenta,
} from './agentes';
import { avancePerfil, avancesDe, crearPerfil, filaPerfil, vistaPerfil } from './perfilOperador';
import {
  MAX_PIN_FALLIDOS,
  MINUTOS_DESHACER,
  alertaAgente,
  comisionBpDe,
  comisionDe,
  cortesLocales,
  exigirPinNuevo,
  sumasDesde,
  zonaHorariaDe,
} from './agentesCaja';
import { hashClave, nuevoId, verificarClave } from './cripto';
import { equipoSemanaEnCurso } from './gerentesZona';
import { enlaceWhatsappA } from './agentesEntrada';
import { bienvenidasDe, mensajeBienvenidaOperador, sinEntrarTarde } from './operacionesBienvenida';
import { ErrorDatos } from './validar';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026, orden de Richard) — todos los países.
 *
 * El Gerente de Operaciones («Operations Manager») trabaja para UN Gerente de Zona y opera su zona con
 * EXACTAMENTE sus mismas herramientas: vender saldo, pagar en efectivo, pagar retiros por pago móvil,
 * registrar y verificar conductores, saldo promocional, equipo en vivo, soporte y su caja. La ÚNICA
 * diferencia: nunca ve el dinero del Gerente (sus ganancias, comisiones, deuda con Divoox, entrega
 * semanal, el fondo que Divoox le da). De ganancias solo ve SU parte de la semana («Tu parte esta
 * semana»), sin la base sobre la que se calcula.
 *
 * - Su sesión es la del panel del Gerente (`agentes_sesiones`) con `operador_id`: opera sobre la cuenta
 *   del Gerente (su zona, su fondo, sus topes) y cada movimiento queda firmado con su nombre.
 * - No tiene código de equipo: los conductores que registra entran al equipo del Gerente.
 * - Su parte la calcula Divoox y la ven los dos; la paga el Gerente de su bolsillo. Divoox no mueve
 *   dinero nuevo ni cambia la liquidación del Gerente.
 * - Cada uno tiene su caja (efectivo en mano); lo que le entrega al Gerente queda anotado.
 */

export const PARTE_MAXIMA_BP = 5_000;
export const MAX_OPERADORES_POR_GERENTE = 10;

export type Operador = {
  id: string;
  agente_id: string;
  nombre: string;
  telefono: string;
  idioma: string;
  parte_bp: number;
  vehiculo: string;
  tope_venta_dia: number | null;
  tope_pago_dia: number | null;
  estado: 'activo' | 'pausado' | 'quitado';
  bloqueado_en: string | null;
  creado_en: string;
  /** C-PALANCA-KYC: 1 = puede registrar y verificar conductores (nace en 0). */
  puede_kyc: number;
};

export const COLUMNAS_OPERADOR =
  'o.id, o.agente_id, o.nombre, o.telefono, o.idioma, o.parte_bp, o.vehiculo, o.tope_venta_dia, o.tope_pago_dia, o.estado, o.bloqueado_en, o.creado_en, o.puede_kyc';

/** La sesión del panel: el Gerente de Zona (operador null) o uno de sus Gerentes de Operaciones. */
export type QuienOpera = Agente & { operador: Operador | null };

export type TipoFirma =
  | 'venta'
  | 'venta_comercio'
  | 'pago'
  | 'retiro'
  | 'promo'
  | 'registro'
  | 'verificacion'
  | 'anulacion'
  | 'entrega'
  | 'adelanto';

/** «Carlos R.»: el nombre corto con el que se firma y se muestra. */
export const nombreCorto = (n: string) => {
  const [primero = '', segundo = ''] = n.trim().split(/\s+/);
  return segundo ? `${primero} ${segundo.charAt(0).toUpperCase()}.` : primero;
};

const finalDe = (telefono: string | null) => {
  const d = String(telefono ?? '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : '';
};

export const parteDe = (ganancias: number, bp: number) =>
  ganancias <= 0 || bp <= 0 ? 0 : Math.floor((ganancias * bp) / 10_000);

// ───────────────────────────── Entrada ─────────────────────────────

export type OperadorEntrada = Operador & {
  pin_hash: string | null;
  pais: string;
  agente_estado: string;
  anotar_a: string | null;
};

/** El Gerente de Operaciones que entra con ese celular (pausado también: así no se dice nada). */
export async function operadorPorCelular(
  db: D1Database,
  escrito: string,
): Promise<OperadorEntrada | null> {
  const digitos = escrito.replace(/\D/g, '');
  if (digitos.length < 7) return null;
  const r = await db
    .prepare(
      `SELECT ${COLUMNAS_OPERADOR}, o.pin_hash, z.pais, a.estado AS agente_estado,
              COALESCE(a.usuario_id, a.creado_por) AS anotar_a
         FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id JOIN zonas z ON z.id = a.zona_id
        WHERE o.estado <> 'quitado'
          AND replace(replace(replace(replace(replace(o.telefono, ' ', ''), '-', ''), '(', ''), ')', ''), '.', '') LIKE '%' || ?`,
    )
    .bind(digitos.slice(-7))
    .all<OperadorEntrada>();
  return (
    r.results.find((x) => {
      const suyo = telefonoCanonico(x.telefono, x.pais);
      return suyo !== null && suyo === telefonoCanonico(escrito, x.pais);
    }) ?? null
  );
}

/** La fila del Gerente de Operaciones de una sesión (activa y de ese Gerente). */
export async function operadorDeSesion(db: D1Database, agenteId: string, operadorId: string) {
  return db
    .prepare(
      `SELECT ${COLUMNAS_OPERADOR} FROM gerentes_operaciones o
        WHERE o.id = ? AND o.agente_id = ? AND o.estado = 'activo'`,
    )
    .bind(operadorId, agenteId)
    .first<Operador>();
}

// ───────────────────────────── Su PIN ─────────────────────────────

export async function tienePinOperador(db: D1Database, operadorId: string) {
  const f = await db
    .prepare('SELECT pin_hash IS NOT NULL AS si FROM gerentes_operaciones WHERE id = ?')
    .bind(operadorId)
    .first<{ si: number }>();
  return Number(f?.si ?? 0) === 1;
}

export async function ponerPinOperador(
  db: D1Database,
  a: QuienOpera & { operador: Operador },
  pin: string,
  actual?: string,
) {
  exigirPinNuevo(pin);
  if (await tienePinOperador(db, a.operador.id)) await exigirPinOperador(db, a, actual ?? '');
  await db
    .prepare('UPDATE gerentes_operaciones SET pin_hash = ?, pin_fallidos = 0 WHERE id = ?')
    .bind(await hashClave(`pin-op:${a.operador.id}:${pin}`), a.operador.id)
    .run();
  await anotarAccion(db, a.id, 'pin_puesto', a.operador.id, 'operaciones').catch(() => undefined);
}

/**
 * Su PIN antes de mover dinero. Cinco equivocados seguidos bloquean SU panel (el del Gerente sigue);
 * lo reactiva su Gerente de Zona desde «Operaciones».
 */
export async function exigirPinOperador(
  db: D1Database,
  a: QuienOpera & { operador: Operador },
  pin: string | undefined,
) {
  const op = a.operador;
  const f = await db
    .prepare(
      `SELECT o.pin_hash, o.pin_fallidos, o.bloqueado_en, g.bloqueado_en AS gerente_bloqueado
         FROM gerentes_operaciones o JOIN agentes g ON g.id = o.agente_id WHERE o.id = ?`,
    )
    .bind(op.id)
    .first<{
      pin_hash: string | null;
      pin_fallidos: number;
      bloqueado_en: string | null;
      gerente_bloqueado: string | null;
    }>();
  if (!f?.pin_hash) throw new ErrorDatos('Primero crea tu PIN de 4 números.', 'pin_falta', 409);
  if (f.gerente_bloqueado)
    throw new ErrorDatos(
      'Tu panel está bloqueado. Habla con Divoox para reactivarlo.',
      'bloqueado',
      403,
    );
  if (f.bloqueado_en)
    throw new ErrorDatos(
      'Tu panel está bloqueado. Pídele a tu Gerente de Zona que lo reactive.',
      'bloqueado',
      403,
    );
  // C-INTENTO-RESERVADO: el intento se reserva antes de comparar, en la misma sentencia que comprueba
  // el tope y el bloqueo (una ráfaga de PIN a la vez ya no prueba más de cinco).
  const r = await db
    .prepare(
      `UPDATE gerentes_operaciones SET pin_fallidos = pin_fallidos + 1
        WHERE id = ?1 AND bloqueado_en IS NULL AND pin_fallidos < ?2
        RETURNING pin_fallidos, datetime('now') AS reservado_en`,
    )
    .bind(op.id, MAX_PIN_FALLIDOS)
    .first<{ pin_fallidos: number; reservado_en: string }>();
  if (!r) {
    // Llegó al tope y la marca no quedó (la petición que reservó el quinto se cortó): se pone aquí,
    // para que su Gerente lo vea bloqueado y lo pueda reactivar.
    await db
      .prepare(
        `UPDATE gerentes_operaciones SET bloqueado_en = COALESCE(bloqueado_en, datetime('now'))
          WHERE id = ?1 AND pin_fallidos >= ?2`,
      )
      .bind(op.id, MAX_PIN_FALLIDOS)
      .run();
    throw new ErrorDatos(
      'Tu panel está bloqueado. Pídele a tu Gerente de Zona que lo reactive.',
      'bloqueado',
      403,
    );
  }
  if (pin && /^\d{4}$/.test(pin) && (await verificarClave(`pin-op:${op.id}:${pin}`, f.pin_hash))) {
    // El acierto borra la cuenta y quita una marca puesta desde esta misma reserva (doble envío).
    await db
      .prepare(
        `UPDATE gerentes_operaciones SET pin_fallidos = 0,
                bloqueado_en = CASE WHEN bloqueado_en >= ?2 THEN NULL ELSE bloqueado_en END
          WHERE id = ?1`,
      )
      .bind(op.id, r.reservado_en)
      .run();
    return;
  }
  if (Number(r.pin_fallidos) >= MAX_PIN_FALLIDOS)
    await db
      .prepare(
        "UPDATE gerentes_operaciones SET bloqueado_en = COALESCE(bloqueado_en, datetime('now')) WHERE id = ?",
      )
      .bind(op.id)
      .run();
  const n = Number(r.pin_fallidos);
  await anotarAccion(db, a.id, 'pin_fallido', op.id, `operaciones · intento ${n}`).catch(
    () => undefined,
  );
  if (n >= MAX_PIN_FALLIDOS) {
    await alertaAgente(
      db,
      a,
      'pin_bloqueado',
      op.id,
      `${MAX_PIN_FALLIDOS} PIN equivocados seguidos (Gerente de Operaciones).`,
    );
    throw new ErrorDatos(
      'Tu panel quedó bloqueado por varios PIN equivocados. Pídele a tu Gerente de Zona que lo reactive.',
      'bloqueado',
      403,
    );
  }
  throw new ErrorDatos('PIN equivocado. Con cinco seguidos tu panel se bloquea.', 'pin', 401);
}

// ───────────────────────────── Firma y topes ─────────────────────────────

/**
 * Firma un movimiento con quién lo hizo (el Gerente o su Gerente de Operaciones). Los de dinero llevan
 * id fijo (`tipo:objeto`): repetir el toque no firma dos veces. Nunca frena la operación: el dinero ya
 * se movió; si la firma falla queda el error en el registro.
 */
export async function firmar(
  db: D1Database,
  a: QuienOpera,
  f: {
    tipo: TipoFirma;
    objeto?: string;
    persona?: string;
    monto?: number;
    efectivo?: number;
    /** Para una anulación: la caja de quien hizo la venta (no la de quien la anula). */
    operadorId?: string | null;
  },
) {
  const objeto = f.objeto ?? '';
  const id = objeto ? `${f.tipo}:${objeto}` : `${f.tipo}:${nuevoId()}`;
  const operador = f.operadorId !== undefined ? f.operadorId : (a.operador?.id ?? null);
  await db
    .prepare(
      `INSERT OR IGNORE INTO operaciones_firmas (id, agente_id, operador_id, tipo, objeto, persona, monto, efectivo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      a.id,
      operador,
      f.tipo,
      objeto,
      nombreCorto(f.persona ?? '').slice(0, 60),
      Math.trunc(f.monto ?? 0),
      Math.trunc(f.efectivo ?? 0),
    )
    .run()
    .catch((e: unknown) => console.error('operaciones: firma', f.tipo, objeto, e));
}

/** Lo que una persona vendió (sin lo anulado) y pagó desde `desde` (sus firmas). */
async function sumasFirmadas(db: D1Database, operadorId: string, desde: string) {
  const f = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN tipo IN ('venta', 'venta_comercio') THEN monto WHEN tipo = 'anulacion' THEN -monto ELSE 0 END), 0) AS vendido,
         COALESCE(SUM(CASE WHEN tipo IN ('venta', 'venta_comercio') THEN 1 ELSE 0 END), 0) AS ventas,
         COALESCE(SUM(CASE WHEN tipo = 'pago' THEN monto ELSE 0 END), 0) AS pagado,
         COALESCE(SUM(CASE WHEN tipo = 'pago' THEN 1 ELSE 0 END), 0) AS pagos,
         COALESCE(SUM(CASE WHEN tipo = 'retiro' THEN monto ELSE 0 END), 0) AS retiros,
         COALESCE(SUM(CASE WHEN tipo = 'retiro' THEN 1 ELSE 0 END), 0) AS retiros_n
         FROM operaciones_firmas WHERE operador_id = ? AND creado_en >= ?`,
    )
    .bind(operadorId, desde)
    .first<Record<string, number>>();
  return {
    vendido: Number(f?.vendido ?? 0),
    ventas: Number(f?.ventas ?? 0),
    pagado: Number(f?.pagado ?? 0),
    pagos: Number(f?.pagos ?? 0),
    retiros: Number(f?.retiros ?? 0),
    retirosN: Number(f?.retiros_n ?? 0),
  };
}

async function efectivoEnMano(db: D1Database, operadorId: string) {
  const f = await db
    .prepare('SELECT COALESCE(SUM(efectivo), 0) AS s FROM operaciones_firmas WHERE operador_id = ?')
    .bind(operadorId)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

/**
 * Los topes diarios propios del Gerente de Operaciones (sin valor = sin tope propio; los del Gerente
 * siguen rigiendo para todos). El día es el de su ciudad.
 */
export async function exigirTopeOperador(
  db: D1Database,
  a: QuienOpera,
  clase: 'venta' | 'pago',
  monto: number,
) {
  const op = a.operador;
  if (!op) return;
  const tope = clase === 'venta' ? op.tope_venta_dia : op.tope_pago_dia;
  if (tope == null) return;
  const hoy = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  const s = await sumasFirmadas(db, op.id, hoy.desdeDia);
  const llevado = clase === 'venta' ? s.vendido : s.pagado + s.retiros;
  if (llevado + monto > Number(tope))
    throw new ErrorDatos(
      clase === 'venta'
        ? 'Esa venta pasa tu tope de ventas del día. Habla con tu Gerente de Zona.'
        : 'Ese pago pasa tu tope de pagos del día. Habla con tu Gerente de Zona.',
      'tope',
      409,
    );
}

// ───────────────────────────── Ganancias y su parte ─────────────────────────────

/**
 * Lo que el Gerente de Zona va ganando esta semana en la moneda de su ciudad: la comisión de lo que se
 * vendió (su caja) más su parte del equipo (su liquidación). NUNCA sale hacia un Gerente de Operaciones:
 * solo se usa para calcular su parte.
 */
export async function gananciasSemanaGerente(db: D1Database, a: Agente) {
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const cortes = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  const [semana, bp, equipo] = await Promise.all([
    sumasDesde(db, a.id, cortes.desdeSemana),
    comisionBpDe(db, a.id),
    a.usuario_id ? equipoSemanaEnCurso(db, a.usuario_id) : Promise.resolve([]),
  ]);
  const deEquipo = equipo
    .filter((x) => x.moneda === ciudad.moneda)
    .reduce((s, x) => s + Number(x.monto), 0);
  return { moneda: ciudad.moneda, total: comisionDe(semana.vendido, bp) + deEquipo };
}

// ───────────────────────────── Lo que ve el Gerente de Operaciones ─────────────────────────────

/** El nombre del Gerente de Zona para quien trabaja («José M.»). */
async function gerenteDe(db: D1Database, a: Agente) {
  const u = a.usuario_id
    ? await db
        .prepare('SELECT nombre FROM usuarios WHERE id = ?')
        .bind(a.usuario_id)
        .first<{ nombre: string }>()
    : null;
  return nombreCorto(u?.nombre || a.nombre);
}

/**
 * «Inicio» del Gerente de Operaciones: SOLO lo suyo. Ni fondo, ni deuda, ni topes de deuda: si se
 * puede pagar se dice con un sí o un no.
 */
export async function resumenOperador(
  db: D1Database,
  a: QuienOpera & { operador: Operador },
  deLaCiudad: {
    ciudad: string;
    pais: string;
    servicioActivo: boolean;
    moneda: string;
    pagaEn: 'USD' | 'VES';
    tasa: { tasa: number; fecha: string } | null;
    topePago: number;
    topeVenta: number;
    ventaMinima: number;
    pagosBloqueados: boolean;
  },
  hayFondo: boolean,
) {
  const op = a.operador;
  const cortes = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  const [hoy, mano, gerente, tienePin, perfil] = await Promise.all([
    sumasFirmadas(db, op.id, cortes.desdeDia),
    efectivoEnMano(db, op.id),
    gerenteDe(db, a),
    tienePinOperador(db, op.id),
    filaPerfil(db, op.id),
  ]);
  return {
    nombre: op.nombre,
    correo: '',
    idioma: op.idioma,
    ...deLaCiudad,
    // C-PALANCA-KYC: la palanca es la SUYA, no la de su Gerente.
    puedeKyc: Number(op.puede_kyc) === 1,
    operaciones: {
      gerente,
      efectivoEnMano: mano,
      topeVentaDia: op.tope_venta_dia,
      topePagoDia: op.tope_pago_dia,
      tuParte: await tuParte(db, a),
      // C-OPERACIONES-PERFIL: la tarjeta «Completa tu perfil» (3 de 7) en su inicio.
      perfil: avancePerfil(perfil, deLaCiudad.pais),
    },
    hayFondo,
    pagadoHoy: hoy.pagado + hoy.retiros,
    vendidoHoy: hoy.vendido,
    tienePin,
  };
}

/** «Tu parte esta semana»: solo el monto (nunca la base ni las ganancias del Gerente). */
export async function tuParte(db: D1Database, a: QuienOpera & { operador: Operador }) {
  const g = await gananciasSemanaGerente(db, a);
  return { monto: parteDe(g.total, Number(a.operador.parte_bp)), moneda: g.moneda };
}

/** «Mi caja» del Gerente de Operaciones: su efectivo en mano, lo de hoy y sus entregas al Gerente. */
export async function cajaOperador(db: D1Database, a: QuienOpera & { operador: Operador }) {
  const op = a.operador;
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const cortes = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  const [hoy, semana, mano, movs, parte] = await Promise.all([
    sumasFirmadas(db, op.id, cortes.desdeDia),
    sumasFirmadas(db, op.id, cortes.desdeSemana),
    efectivoEnMano(db, op.id),
    db
      .prepare(
        `SELECT tipo, monto, creado_en FROM operaciones_firmas
          WHERE operador_id = ? AND tipo IN ('entrega', 'adelanto') ORDER BY creado_en DESC LIMIT 20`,
      )
      .bind(op.id)
      .all<{ tipo: string; monto: number; creado_en: string }>(),
    tuParte(db, a),
  ]);
  const efectivoHoy = await db
    .prepare(
      `SELECT COALESCE(SUM(efectivo), 0) AS s FROM operaciones_firmas
        WHERE operador_id = ? AND creado_en >= ? AND tipo NOT IN ('entrega', 'adelanto')`,
    )
    .bind(op.id, cortes.desdeDia)
    .first<{ s: number }>();
  return {
    operaciones: true as const,
    moneda: ciudad.moneda,
    pagaEn: ciudad.pagaEn,
    dia: cortes.dia,
    gerente: await gerenteDe(db, a),
    efectivoEnMano: mano,
    hoy: { ...hoy, efectivoNeto: Number(efectivoHoy?.s ?? 0) },
    semana,
    tuParte: parte,
    movimientos: movs.results.map((m) => ({
      tipo: m.tipo as 'entrega' | 'adelanto',
      monto: Number(m.monto),
      cuando: m.creado_en,
    })),
  };
}

// ───────────────────────────── Historial firmado ─────────────────────────────

type FilaFirma = {
  id: string;
  operador_id: string | null;
  tipo: TipoFirma;
  objeto: string;
  persona: string;
  monto: number;
  efectivo: number;
  creado_en: string;
  quien: string | null;
  anulada: number | null;
};

export type MovimientoFirmado = {
  tipo: string;
  numero: string;
  ventaId: string | null;
  anulable: boolean;
  medio: string | null;
  monto: number;
  refMonto: number | null;
  cuando: string;
  conductor: string;
  concepto: string;
  motivo: string;
  /** Quién lo hizo: «Carlos R.» (un Gerente de Operaciones), '' (el Gerente) o null (antes de firmar). */
  hechoPor: string | null;
};

const numeroDeFirma = (f: Pick<FilaFirma, 'tipo' | 'objeto'>) =>
  f.tipo === 'pago'
    ? numeroRecibo(f.objeto)
    : f.tipo === 'venta' || f.tipo === 'venta_comercio' || f.tipo === 'anulacion'
      ? numeroReciboVenta(f.objeto)
      : '';

function aMovimiento(f: FilaFirma): MovimientoFirmado {
  const esVenta = f.tipo === 'venta';
  const vence = new Date(`${f.creado_en.replace(' ', 'T')}Z`).getTime() + MINUTOS_DESHACER * 60_000;
  return {
    tipo: esVenta && f.anulada ? 'venta_anulada' : f.tipo,
    numero: numeroDeFirma(f),
    ventaId: esVenta ? f.objeto : null,
    anulable: esVenta && !f.anulada && vence > Date.now(),
    medio:
      f.tipo === 'venta' || f.tipo === 'venta_comercio'
        ? f.efectivo > 0
          ? 'efectivo'
          : 'pago_movil'
        : null,
    monto: Number(f.monto),
    refMonto: null,
    cuando: f.creado_en,
    conductor: f.persona,
    // Lo que no es venta ni pago lleva su propio nombre («firma_entrega» no es la entrega a Divoox).
    concepto: f.tipo === 'venta' || f.tipo === 'pago' ? '' : `firma_${f.tipo}`,
    motivo: '',
    hechoPor: f.operador_id ? nombreCorto(f.quien ?? '') : '',
  };
}

const SELECT_FIRMAS = `SELECT f.id, f.operador_id, f.tipo, f.objeto, f.persona, f.monto, f.efectivo, f.creado_en,
       o.nombre AS quien,
       CASE WHEN f.tipo = 'venta' THEN (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = f.objeto) END AS anulada
  FROM operaciones_firmas f LEFT JOIN gerentes_operaciones o ON o.id = f.operador_id`;

/** El historial del Gerente de Operaciones: SOLO lo que hizo él (y su efectivo con el Gerente). */
export async function historialOperador(db: D1Database, a: QuienOpera & { operador: Operador }) {
  const { results } = await db
    .prepare(
      `${SELECT_FIRMAS} WHERE f.agente_id = ? AND f.operador_id = ? AND f.tipo <> 'anulacion'
        ORDER BY f.creado_en DESC, f.rowid DESC LIMIT 100`,
    )
    .bind(a.id, a.operador.id)
    .all<FilaFirma>();
  return results.map(aMovimiento);
}

/**
 * El historial del Gerente de Zona, firmado: lo de siempre (pagos, ventas y su libro con Divoox) con
 * quién hizo cada pago y cada venta, más lo que solo existe firmado (retiros, verificaciones,
 * registros, promociones, ventas a comercios y el efectivo con sus Gerentes de Operaciones).
 */
export async function historialGerenteFirmado(
  db: D1Database,
  a: Agente,
  base: Omit<MovimientoFirmado, 'hechoPor'>[],
) {
  const { results } = await db
    .prepare(
      `${SELECT_FIRMAS} WHERE f.agente_id = ? AND f.creado_en > datetime('now', '-90 days')
        ORDER BY f.creado_en DESC, f.rowid DESC LIMIT 300`,
    )
    .bind(a.id)
    .all<FilaFirma>();
  const quienVenta = new Map<string, string>();
  const quienPago = new Map<string, string>();
  for (const f of results) {
    const quien = f.operador_id ? nombreCorto(f.quien ?? '') : '';
    if (f.tipo === 'venta') quienVenta.set(f.objeto, quien);
    if (f.tipo === 'pago') quienPago.set(numeroRecibo(f.objeto), quien);
  }
  const deSiempre: MovimientoFirmado[] = base.map((m) => ({
    ...m,
    hechoPor:
      m.ventaId != null
        ? (quienVenta.get(m.ventaId) ?? null)
        : m.tipo === 'pago'
          ? (quienPago.get(m.numero) ?? null)
          : null,
  }));
  const soloFirmados = results
    .filter((f) => !['venta', 'pago', 'anulacion'].includes(f.tipo))
    .map(aMovimiento);
  return [...deSiempre, ...soloFirmados]
    .sort((x, y) => (x.cuando < y.cuando ? 1 : x.cuando > y.cuando ? -1 : 0))
    .slice(0, 100);
}

// ───────────────────────────── La pestaña «Operaciones» del Gerente ─────────────────────────────

/** Sus Gerentes de Operaciones con lo de hoy, su efectivo en mano y su parte de la semana. */
export async function operacionesDelGerente(db: D1Database, a: Agente) {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS_OPERADOR}, o.pin_hash IS NOT NULL AS con_pin FROM gerentes_operaciones o
        WHERE o.agente_id = ? AND o.estado <> 'quitado' ORDER BY o.creado_en`,
    )
    .bind(a.id)
    .all<Operador & { con_pin: number }>();
  const cortes = cortesLocales(await zonaHorariaDe(db, a.zona_id));
  const ganancias = await gananciasSemanaGerente(db, a);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const perfiles = await avancesDe(db, results, ciudad.pais);
  const bienvenidas = await bienvenidasDe(
    db,
    a.usuario_id ?? (await anotarADe(db, a.id)),
    results.map((o) => o.id),
  );
  const personas = [];
  for (const o of results) {
    const [hoy, mano, conexion] = await Promise.all([
      sumasFirmadas(db, o.id, cortes.desdeDia),
      efectivoEnMano(db, o.id),
      conexionAhora(db, o.id),
    ]);
    personas.push({
      id: o.id,
      nombre: o.nombre,
      nombreCorto: nombreCorto(o.nombre),
      telefonoFinal: finalDe(o.telefono),
      estado: o.estado,
      bloqueado: Boolean(o.bloqueado_en),
      conPin: Number(o.con_pin) === 1,
      parteBp: Number(o.parte_bp),
      vehiculo: o.vehiculo,
      topeVentaDia: o.tope_venta_dia == null ? null : Number(o.tope_venta_dia),
      topePagoDia: o.tope_pago_dia == null ? null : Number(o.tope_pago_dia),
      hoy: { vendido: hoy.vendido, pagado: hoy.pagado + hoy.retiros },
      efectivoEnMano: mano,
      parteSemana: parteDe(ganancias.total, Number(o.parte_bp)),
      conectado: conexion.conectado,
      ultimaVez: conexion.ultimaVez,
      // C-OPERACIONES-PERFIL: «3 de 7» y lo que le falta.
      perfil: perfiles.get(o.id) ?? avancePerfil(null, ciudad.pais),
      creadoEn: o.creado_en,
      ...vistaBienvenida(o, bienvenidas, conexion.ultimaVez, a.nombre, ciudad.nombre),
    });
  }
  return {
    // C-OPERACIONES-BIENVENIDA: quién lleva más de 24 horas sin entrar (el aviso de arriba).
    sinEntrar: personas
      .filter((p) => p.sinEntrarAviso)
      .map((p) => ({ id: p.id, nombre: p.nombreCorto, telefonoRevisar: p.telefonoRevisar })),
    // C-OPERACIONES-PERFIL: la ciudad del alta (la de la zona del Gerente).
    ciudades: [{ id: a.zona_id, nombre: ciudad.nombre }],
    moneda: ganancias.moneda,
    gananciasSemana: ganancias.total,
    partesSemana: personas
      .filter((p) => p.estado === 'activo' || p.estado === 'pausado')
      .reduce((s, p) => s + p.parteSemana, 0),
    maximo: MAX_OPERADORES_POR_GERENTE,
    personas,
  };
}

/** Un celular ya usado por un Gerente de Zona o por otro Gerente de Operaciones (no quitado). */
async function celularOcupado(db: D1Database, telefono: string, pais: string, excepto = '') {
  const llave = telefonoCanonico(telefono, pais);
  if (!llave) return false;
  const digitos = llave.replace(/\D/g, '').slice(-7);
  const filas = await db
    .prepare(
      `SELECT x.telefono, z.pais FROM (
         SELECT a.telefono, a.zona_id FROM agentes a WHERE a.telefono IS NOT NULL
         UNION ALL
         SELECT o.telefono, g.zona_id FROM gerentes_operaciones o JOIN agentes g ON g.id = o.agente_id
          WHERE o.estado <> 'quitado' AND o.id <> ?2
       ) x JOIN zonas z ON z.id = x.zona_id
       WHERE replace(replace(replace(replace(replace(x.telefono, ' ', ''), '-', ''), '(', ''), ')', ''), '.', '') LIKE '%' || ?1`,
    )
    .bind(digitos, excepto)
    .all<{ telefono: string; pais: string }>();
  return filas.results.some((f) => telefonoCanonico(f.telefono, f.pais) === llave);
}

export type DatosOperador = {
  nombre: string;
  telefono: string;
  /** C-OPERACIONES-PERFIL: la ciudad donde atiende (una de las del Gerente). */
  zonaId: string;
  parteBp: number;
  topeVentaDia: number | null;
  topePagoDia: number | null;
  idioma: 'es' | 'en';
  vehiculo: string;
};

function exigirParteYTopes(d: Partial<DatosOperador>) {
  if (d.parteBp !== undefined && (d.parteBp < 0 || d.parteBp > PARTE_MAXIMA_BP))
    throw new ErrorDatos('La parte va de 0 % a 50 %.', 'parte', 422);
  for (const t of [d.topeVentaDia, d.topePagoDia])
    if (t != null && (t < 100 || t > TOPES_AGENTE.diaMaximo))
      throw new ErrorDatos('Ese tope diario está fuera de los límites.', 'tope', 422);
}

/** Agregar a un Gerente de Operaciones (solo el Gerente de Zona, desde su panel). */
export async function agregarOperador(db: D1Database, a: QuienOpera, d: DatosOperador) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
  exigirParteYTopes(d);
  if (d.zonaId !== a.zona_id)
    throw new ErrorDatos('Elige una de las ciudades de tu zona.', 'zonaId', 422);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const tel = telefonoCanonico(d.telefono, ciudad.pais);
  if (!tel) throw new ErrorDatos('Escribe un celular válido.', 'telefono', 422);
  if (await celularOcupado(db, d.telefono, ciudad.pais))
    throw new ErrorDatos(
      'Ese celular ya entra a un panel de Gerente. Usa otro número.',
      'telefono',
      409,
    );
  const n = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM gerentes_operaciones WHERE agente_id = ? AND estado <> 'quitado'",
    )
    .bind(a.id)
    .first<{ n: number }>();
  if (Number(n?.n ?? 0) >= MAX_OPERADORES_POR_GERENTE)
    throw new ErrorDatos(
      'Llegaste al máximo de Gerentes de Operaciones. Quita uno para agregar otro.',
      undefined,
      409,
    );
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono, idioma, parte_bp, tope_venta_dia, tope_pago_dia, vehiculo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        a.id,
        nombrePropio(d.nombre),
        `+${tel.replace(/\D/g, '')}`,
        d.idioma,
        Math.trunc(d.parteBp),
        d.topeVentaDia,
        d.topePagoDia,
        d.vehiculo,
      ),
    crearPerfil(db, id, a.id, d.zonaId),
  ]);
  await anotarAccion(db, a.id, 'operaciones_agregado', id, nombreCorto(d.nombre));
  return id;
}

async function suyo(db: D1Database, a: Agente, id: string) {
  const o = await db
    .prepare(
      `SELECT ${COLUMNAS_OPERADOR} FROM gerentes_operaciones o
        WHERE o.id = ? AND o.agente_id = ? AND o.estado <> 'quitado'`,
    )
    .bind(id, a.id)
    .first<Operador>();
  if (!o) throw new ErrorDatos('Ese Gerente de Operaciones no es de tu equipo.', undefined, 404);
  return o;
}

/**
 * Pausar, reanudar o quitar (pausar y quitar cierran su sesión en el acto), cambiar su parte o sus
 * topes, o borrar su PIN para que cree uno nuevo (también lo desbloquea).
 */
export async function cambiarOperador(
  db: D1Database,
  a: QuienOpera,
  id: string,
  c: {
    estado?: 'activo' | 'pausado' | 'quitado';
    nombre?: string;
    telefono?: string;
    parteBp?: number;
    topeVentaDia?: number | null;
    topePagoDia?: number | null;
    nuevoPin?: boolean;
    vehiculo?: string;
  },
) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
  exigirParteYTopes(c);
  const o = await suyo(db, a, id);
  const sets: string[] = ["cambiado_en = datetime('now')"];
  const vals: unknown[] = [];
  if (c.nombre !== undefined) {
    const nombre = c.nombre.trim();
    if (nombre.length < 3) throw new ErrorDatos('Escribe su nombre y apellido.', 'nombre', 422);
    sets.push('nombre = ?');
    vals.push(nombre);
  }
  // Cambiar el celular cierra su sesión: entra de nuevo con el número nuevo.
  let celularNuevo = false;
  let telefonoFinal = o.telefono;
  if (c.telefono !== undefined) {
    const ciudad = await ciudadAgentes(db, a.zona_id);
    const tel = telefonoCanonico(c.telefono, ciudad.pais);
    if (!tel) throw new ErrorDatos('Escribe un celular válido.', 'telefono', 422);
    const nuevo = `+${tel.replace(/\D/g, '')}`;
    if (nuevo !== o.telefono) {
      if (await celularOcupado(db, c.telefono, ciudad.pais, o.id))
        throw new ErrorDatos(
          'Ese celular ya entra a un panel de Gerente. Usa otro número.',
          'telefono',
          409,
        );
      sets.push('telefono = ?');
      vals.push(nuevo);
      celularNuevo = true;
      telefonoFinal = nuevo;
    }
  }
  if (c.estado) {
    sets.push('estado = ?');
    vals.push(c.estado);
    if (c.estado === 'activo') sets.push('bloqueado_en = NULL', 'pin_fallidos = 0');
  }
  if (c.vehiculo !== undefined) {
    sets.push('vehiculo = ?');
    vals.push(c.vehiculo);
  }
  if (c.parteBp !== undefined) {
    sets.push('parte_bp = ?');
    vals.push(Math.trunc(c.parteBp));
  }
  if (c.topeVentaDia !== undefined) {
    sets.push('tope_venta_dia = ?');
    vals.push(c.topeVentaDia);
  }
  if (c.topePagoDia !== undefined) {
    sets.push('tope_pago_dia = ?');
    vals.push(c.topePagoDia);
  }
  if (c.nuevoPin) sets.push('pin_hash = NULL', 'pin_fallidos = 0', 'bloqueado_en = NULL');
  const lote = [
    db
      .prepare(`UPDATE gerentes_operaciones SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...vals, o.id),
  ];
  // Pausar, quitar, borrar su PIN o cambiar su celular: su sesión se cierra en ese mismo momento, y
  // queda anotada la salida con su motivo.
  const motivo: MotivoSalida | null =
    c.estado === 'quitado'
      ? 'quitado'
      : c.estado === 'pausado'
        ? 'pausado'
        : c.nuevoPin
          ? 'nuevo_pin'
          : celularNuevo
            ? 'celular_cambiado'
            : null;
  if (motivo)
    lote.push(
      db.prepare('DELETE FROM agentes_sesiones WHERE operador_id = ?').bind(o.id),
      salidaOperador(db, { operadorId: o.id }, motivo),
    );
  await db.batch(lote);
  await anotarAccion(
    db,
    a.id,
    'operaciones_cambio',
    o.id,
    JSON.stringify({ ...c, nuevoPin: c.nuevoPin ? true : undefined }).slice(0, 200),
  );
  // C-OPERACIONES-BIENVENIDA: con celular nuevo, la ruta le manda la bienvenida a ese número.
  return {
    celularNuevo,
    telefono: telefonoFinal,
    nombre: o.nombre,
    idioma: (o.idioma === 'en' ? 'en' : 'es') as 'es' | 'en',
  };
}

/** La cuenta donde se anotan los mensajes de un Gerente de Zona (la suya o la de quien lo creó). */
export async function anotarADe(db: D1Database, agenteId: string) {
  const f = await db
    .prepare('SELECT COALESCE(usuario_id, creado_por) AS u FROM agentes WHERE id = ?')
    .bind(agenteId)
    .first<{ u: string | null }>();
  return f?.u ?? null;
}

/**
 * C-OPERACIONES-BIENVENIDA: lo que se ve de la bienvenida y de su primera entrada (solo lee). Pasadas
 * 24 horas sin entrar, el aviso y el número guardado entero para revisarlo.
 */
function vistaBienvenida(
  o: Operador,
  b: Awaited<ReturnType<typeof bienvenidasDe>>,
  ultimaVez: string | null,
  gerente: string,
  ciudad: string,
) {
  const bienvenida = b.get(o.id) ?? null;
  const nuncaEntro = ultimaVez == null;
  const llego = bienvenida?.estado === 'entregado' || bienvenida?.estado === 'leido';
  const idioma = o.idioma === 'en' ? 'en' : 'es';
  return {
    bienvenida,
    nuncaEntro,
    sinEntrarAviso:
      o.estado === 'activo' && sinEntrarTarde(nuncaEntro, bienvenida?.en ?? o.creado_en),
    telefonoRevisar: nuncaEntro ? o.telefono : null,
    whatsapp:
      nuncaEntro && !llego
        ? enlaceWhatsappA(o.telefono, mensajeBienvenidaOperador(o.nombre, gerente, ciudad, idioma))
        : null,
  };
}

/**
 * El efectivo entre el Gerente y su Gerente de Operaciones: «Recibí su efectivo» (entrega: baja lo
 * que tiene en mano, nunca más de lo que tiene) o «Le di efectivo para pagar» (adelanto: sube).
 */
export async function moverEfectivo(
  db: D1Database,
  a: QuienOpera,
  id: string,
  tipo: 'entrega' | 'adelanto',
  monto: number,
) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
  if (!Number.isSafeInteger(monto) || monto <= 0 || monto > TOPES_AGENTE.anotacionMaxima)
    throw new ErrorDatos('El monto no es válido.', 'monto', 422);
  const o = await suyo(db, a, id);
  if (tipo === 'entrega' && monto > (await efectivoEnMano(db, o.id)))
    throw new ErrorDatos('Es más de lo que tiene en mano.', 'monto', 409);
  await firmar(db, a, {
    tipo,
    persona: o.nombre,
    monto,
    efectivo: tipo === 'entrega' ? -monto : monto,
    operadorId: o.id,
  });
  await anotarAccion(db, a.id, `operaciones_${tipo}`, o.id, String(monto));
  return { efectivoEnMano: await efectivoEnMano(db, o.id) };
}

/** Superadmin: los Gerentes de Operaciones de un Gerente (sin PIN ni nada privado). */
export async function operacionesParaElEquipo(db: D1Database, agenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS_OPERADOR} FROM gerentes_operaciones o WHERE o.agente_id = ?
        ORDER BY o.estado = 'quitado', o.creado_en`,
    )
    .bind(agenteId)
    .all<Operador>();
  const zona = await db
    .prepare('SELECT z.pais FROM agentes a JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?')
    .bind(agenteId)
    .first<{ pais: string }>();
  const perfiles = await avancesDe(db, results, zona?.pais ?? '');
  const g = await db
    .prepare('SELECT nombre, zona_id FROM agentes WHERE id = ?')
    .bind(agenteId)
    .first<{ nombre: string; zona_id: string }>();
  const ciudad = g ? await ciudadAgentes(db, g.zona_id) : { nombre: '' };
  const bienvenidas = await bienvenidasDe(
    db,
    await anotarADe(db, agenteId),
    results.map((o) => o.id),
  );
  // C-CONTACTO-DE-ATENCION: quién atiende a los conductores de la zona (si es uno de estos).
  const atiende = await db
    .prepare(
      `SELECT c.atiende_operador_id AS id FROM agentes a JOIN gerente_contacto c ON c.usuario_id = a.usuario_id
        WHERE a.id = ?`,
    )
    .bind(agenteId)
    .first<{ id: string | null }>();
  const lista = [];
  for (const o of results)
    lista.push({
      id: o.id,
      nombre: o.nombre,
      telefono: o.telefono,
      atiende: o.estado === 'activo' && atiende?.id === o.id,
      estado: o.estado,
      bloqueado: Boolean(o.bloqueado_en),
      parteBp: Number(o.parte_bp),
      vehiculo: o.vehiculo,
      puedeKyc: Number(o.puede_kyc) === 1,
      topeVentaDia: o.tope_venta_dia,
      topePagoDia: o.tope_pago_dia,
      efectivoEnMano: await efectivoEnMano(db, o.id),
      perfil: perfiles.get(o.id) ?? avancePerfil(null, zona?.pais ?? ''),
      creadoEn: o.creado_en,
      ...vistaBienvenida(
        o,
        bienvenidas,
        (await conexionAhora(db, o.id)).ultimaVez,
        g?.nombre ?? '',
        ciudad.nombre,
      ),
    });
  return lista;
}

// ───────────────────────────── Conexión (entradas y salidas) ─────────────────────────────

/** Sin salida y usado en los últimos minutos = conectado ahora (el uso se toca cada 5 minutos). */
export const MINUTOS_CONECTADO = 10;

export type MotivoSalida =
  'salio' | 'otro_aparato' | 'pausado' | 'quitado' | 'nuevo_pin' | 'celular_cambiado';

/** Entró (código y PIN correctos): se abre su fila; la que tuviera abierta se cierra («otro aparato»). */
export async function anotarEntradaOperador(
  db: D1Database,
  agenteId: string,
  operadorId: string,
  sesionId: string,
) {
  await db.batch([
    db
      .prepare(
        `UPDATE operaciones_conexiones SET salida_en = ultima_en, motivo = 'otro_aparato'
          WHERE operador_id = ? AND salida_en IS NULL AND id <> ?`,
      )
      .bind(operadorId, sesionId),
    db
      .prepare(
        `INSERT INTO operaciones_conexiones (id, agente_id, operador_id) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET ultima_en = datetime('now')`,
      )
      .bind(sesionId, agenteId, operadorId),
  ]);
}

/** Sigue usando el panel (se llama junto con el toque de la sesión: cada 5 minutos como mucho). */
export async function anotarUsoOperador(db: D1Database, sesionId: string) {
  await db
    .prepare(
      "UPDATE operaciones_conexiones SET ultima_en = datetime('now') WHERE id = ? AND salida_en IS NULL",
    )
    .bind(sesionId)
    .run();
}

/** Salió: por su sesión (tocó «Salir») o todas las de esa persona (pausa, quitar, PIN nuevo…). */
export function salidaOperador(
  db: D1Database,
  donde: { sesionId: string } | { operadorId: string },
  motivo: MotivoSalida,
) {
  return 'sesionId' in donde
    ? db
        .prepare(
          "UPDATE operaciones_conexiones SET salida_en = datetime('now'), motivo = ? WHERE id = ? AND salida_en IS NULL",
        )
        .bind(motivo, donde.sesionId)
    : db
        .prepare(
          "UPDATE operaciones_conexiones SET salida_en = datetime('now'), motivo = ? WHERE operador_id = ? AND salida_en IS NULL",
        )
        .bind(motivo, donde.operadorId);
}

type FilaConexion = {
  entrada_en: string;
  ultima_en: string;
  salida_en: string | null;
  motivo: string;
};

/** Conectado ahora y la última vez que usó el panel. */
async function conexionAhora(db: D1Database, operadorId: string) {
  const f = await db
    .prepare(
      `SELECT MAX(ultima_en) AS ultima,
              MAX(CASE WHEN salida_en IS NULL AND ultima_en > datetime('now', ?) THEN 1 ELSE 0 END) AS ahora
         FROM operaciones_conexiones WHERE operador_id = ?`,
    )
    .bind(`-${MINUTOS_CONECTADO} minutes`, operadorId)
    .first<{ ultima: string | null; ahora: number | null }>();
  return { conectado: Number(f?.ahora ?? 0) === 1, ultimaVez: f?.ultima ?? null };
}

/** «2026-12-08» en la zona horaria de la ciudad, para una hora guardada en UTC. */
const diaLocal = (sql: string, tz: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(`${sql.replace(' ', 'T')}Z`));

// ───────────────────────────── La ficha de cada uno (solo su Gerente) ─────────────────────────────

export const DIAS_FICHA = 7;

type FilaActividad = {
  id: string;
  operador_id: string | null;
  tipo: TipoFirma;
  objeto: string;
  persona: string;
  monto: number;
  efectivo: number;
  creado_en: string;
};

function aActividad(f: FilaActividad, nombres: Map<string, string>) {
  return {
    id: f.id,
    operadorId: f.operador_id,
    quien: f.operador_id ? (nombres.get(f.operador_id) ?? '') : '',
    tipo: f.tipo,
    persona: f.persona,
    monto: Number(f.monto),
    efectivo: Number(f.efectivo),
    cuando: f.creado_en,
    // Un retiro por pago móvil se paga con captura: el Gerente la abre desde aquí.
    captura: f.tipo === 'retiro' && f.objeto ? f.objeto : null,
  };
}

/**
 * Todo lo que hizo cada Gerente de Operaciones, firmado, lo más nuevo primero. Con `operadorId`, solo
 * esa persona. Solo para el Gerente de Zona (lo de sus Gerentes de Operaciones; nunca lo suyo propio).
 */
export async function actividadOperaciones(
  db: D1Database,
  a: QuienOpera,
  operadorId: string | null = null,
  limite = 200,
) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
  const { results: gente } = await db
    .prepare('SELECT id, nombre FROM gerentes_operaciones WHERE agente_id = ?')
    .bind(a.id)
    .all<{ id: string; nombre: string }>();
  const nombres = new Map(gente.map((g) => [g.id, nombreCorto(g.nombre)]));
  if (operadorId && !nombres.has(operadorId))
    throw new ErrorDatos('Ese Gerente de Operaciones no es de tu equipo.', undefined, 404);
  const { results } = await db
    .prepare(
      `SELECT id, operador_id, tipo, objeto, persona, monto, efectivo, creado_en FROM operaciones_firmas
        WHERE agente_id = ? AND operador_id IS NOT NULL AND (?2 IS NULL OR operador_id = ?2)
        ORDER BY creado_en DESC, id DESC LIMIT ?3`,
    )
    .bind(a.id, operadorId, Math.min(Math.max(limite, 1), 500))
    .all<FilaActividad>();
  return {
    personas: gente.map((g) => ({ id: g.id, nombreCorto: nombreCorto(g.nombre) })),
    actividad: results.map((f) => aActividad(f, nombres)),
  };
}

type SumasDia = {
  vendido: number;
  pagado: number;
  retiros: number;
  entregado: number;
  adelantos: number;
  /** Efectivo de ventas que le entró ese día menos lo que pagó con él (sin entregas ni adelantos). */
  efectivo: number;
};
const sumasVacias = (): SumasDia => ({
  vendido: 0,
  pagado: 0,
  retiros: 0,
  entregado: 0,
  adelantos: 0,
  efectivo: 0,
});

function sumar(s: SumasDia, f: { tipo: TipoFirma; monto: number; efectivo: number }) {
  const m = Number(f.monto);
  if (f.tipo === 'venta' || f.tipo === 'venta_comercio') s.vendido += m;
  else if (f.tipo === 'anulacion') s.vendido -= m;
  else if (f.tipo === 'pago') s.pagado += m;
  else if (f.tipo === 'retiro') s.retiros += m;
  else if (f.tipo === 'entrega') s.entregado += m;
  else if (f.tipo === 'adelanto') s.adelantos += m;
  if (f.tipo !== 'entrega' && f.tipo !== 'adelanto') s.efectivo += Number(f.efectivo);
}

/**
 * La ficha de un Gerente de Operaciones para su Gerente de Zona: sus datos, si está conectado, sus
 * entradas y salidas de cada día, su dinero (en mano, lo que le debe, hoy, la semana y día por día,
 * con las entregas) y todo lo que hizo.
 */
export async function fichaOperador(db: D1Database, a: QuienOpera, id: string) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
  const o = await suyo(db, a, id);
  const tz = await zonaHorariaDe(db, a.zona_id);
  const cortes = cortesLocales(tz);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const desde = cortesLocales(tz, new Date(Date.now() - (DIAS_FICHA - 1) * 86_400_000)).desdeDia;
  const conPin = await tienePinOperador(db, o.id);
  const [ahora, mano, conexiones, firmas, ganancias, actividad] = await Promise.all([
    conexionAhora(db, o.id),
    efectivoEnMano(db, o.id),
    db
      .prepare(
        `SELECT entrada_en, ultima_en, salida_en, motivo FROM operaciones_conexiones
          WHERE operador_id = ? AND (entrada_en >= ? OR salida_en IS NULL) ORDER BY entrada_en DESC LIMIT 200`,
      )
      .bind(o.id, desde)
      .all<FilaConexion>(),
    db
      .prepare(
        `SELECT tipo, monto, efectivo, creado_en FROM operaciones_firmas
          WHERE operador_id = ? AND creado_en >= ? ORDER BY creado_en`,
      )
      .bind(o.id, desde < cortes.desdeSemana ? desde : cortes.desdeSemana)
      .all<{ tipo: TipoFirma; monto: number; efectivo: number; creado_en: string }>(),
    gananciasSemanaGerente(db, a),
    actividadOperaciones(db, a, o.id),
  ]);
  const hoy = sumasVacias();
  const semana = sumasVacias();
  const porDia = new Map<string, SumasDia>();
  for (const f of firmas.results) {
    if (f.creado_en >= cortes.desdeDia) sumar(hoy, f);
    if (f.creado_en >= cortes.desdeSemana) sumar(semana, f);
    if (f.creado_en >= desde) {
      const dia = diaLocal(f.creado_en, tz);
      const s = porDia.get(dia) ?? sumasVacias();
      sumar(s, f);
      porDia.set(dia, s);
    }
  }
  const entradasPorDia = new Map<
    string,
    { entrada: string; ultima: string; salida: string | null; motivo: string; abierta: boolean }[]
  >();
  for (const c of conexiones.results) {
    const dia = diaLocal(c.entrada_en, tz);
    const lista = entradasPorDia.get(dia) ?? [];
    lista.push({
      entrada: c.entrada_en,
      ultima: c.ultima_en,
      salida: c.salida_en,
      motivo: c.motivo,
      abierta: c.salida_en == null,
    });
    entradasPorDia.set(dia, lista);
  }
  const dias = [];
  for (let i = 0; i < DIAS_FICHA; i++) {
    const dia = cortesLocales(tz, new Date(Date.now() - i * 86_400_000)).dia;
    dias.push({
      dia,
      dinero: porDia.get(dia) ?? sumasVacias(),
      conexiones: (entradasPorDia.get(dia) ?? []).sort((x, y) => (x.entrada < y.entrada ? -1 : 1)),
    });
  }
  return {
    moneda: ciudad.moneda,
    // Los retiros por pago móvil existen solo en Venezuela.
    pagoMovil: ciudad.pais === 'VE',
    persona: {
      id: o.id,
      nombre: o.nombre,
      nombreCorto: nombreCorto(o.nombre),
      telefono: o.telefono,
      idioma: o.idioma,
      estado: o.estado,
      bloqueado: Boolean(o.bloqueado_en),
      conPin,
      parteBp: Number(o.parte_bp),
      vehiculo: o.vehiculo,
      topeVentaDia: o.tope_venta_dia == null ? null : Number(o.tope_venta_dia),
      topePagoDia: o.tope_pago_dia == null ? null : Number(o.tope_pago_dia),
      creadoEn: o.creado_en,
    },
    conexion: ahora,
    dinero: {
      efectivoEnMano: mano,
      // Lo que tiene en mano del Gerente y aún no le entregó (si le dio de más para pagar, es cero).
      leDebe: Math.max(mano, 0),
      parteSemana: parteDe(ganancias.total, Number(o.parte_bp)),
      hoy,
      semana,
    },
    dias,
    actividad: actividad.actividad,
    // C-OPERACIONES-PERFIL: lo que llenó en «Mi perfil» y lo que le falta.
    perfil: await vistaPerfil(db, o.id, a.zona_id),
  };
}
