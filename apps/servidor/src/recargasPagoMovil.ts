import {
  BANCOS_VENEZUELA,
  RECARGA_RECIBIDA_MAX_PB,
  acreditadoPorRecibido,
  equivalenteLocal,
  recibidoMaximo,
  usaPagoMovil,
} from '@tumbite/compartido';
import {
  type Agente,
  COLUMNAS_AGENTE,
  ciudadAgentes,
  dolaresEnPalabras,
  reciboDeVenta,
  saldoAgente,
  venderSaldo,
  ventaMinimaDe,
} from './agentes';
import { cortesLocales, zonaHorariaDe } from './agentesCaja';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { leerConfigPais } from './internacional/paises';
import { notificar } from './notificaciones';
import { motivoEnFrase } from './motivoEnFrase';
import { pagoMovilDeQuienAtiende } from './pagoMovilQuienAtiende';
import {
  DATOS_AVISO_RECARGA,
  type RecargaPorAvisar,
  avisarOperaciones,
  avisoRecargas,
} from './recargasAvisos';
import { tasaVigente } from './rutas/tasasReferencia';
import { reglasSaldoDe } from './saldoPrepagoGerente';
import { ErrorDatos } from './validar';
import {
  exigirRecargaDelGerente,
  exigirSuGerente,
  mismoPago,
  recargaDelGerenteParecida,
  sinCeros,
} from './recargaDelGerente';
import { cerrarConVenta, rechazarSinVenta, ventaDeRecarga } from './ventaDeRecarga';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard: «que las personas hagan el pago, adjunten la captura, lo
 * hagan al pago móvil para que el gerente verifique ese pago móvil y le active el saldo a la persona…
 * que eso esté funcionando») — Venezuela (todo país con pago móvil).
 *
 * 1. El conductor paga al pago móvil del responsable de recargas de su ciudad y toca «Ya pagué»: el
 *    monto en dólares de saldo (desde la venta mínima), si pagó en bolívares o dólares (en bolívares,
 *    el monto exacto a la tasa BCV del día), la referencia, el banco desde donde pagó y la captura.
 * 2. La solicitud le llega al instante al responsable (aviso al celular y bandeja «Recargas por
 *    confirmar»). El responsable de cada ciudad se elige en el ajuste de la ciudad; sin elegir, es el
 *    Gerente de Zona de la ciudad.
 * 3. «Sí llegó» acredita con el MISMO circuito de la venta de saldo (`venderSaldo`: su saldo para
 *    vender, sus topes, la tasa que quedó fijada, el registro en bolívares y su billetera), una sola vez
 *    aunque se toque dos veces (la venta lleva el id de la recarga). «No llegó» lleva su motivo y el
 *    conductor puede corregir y enviar de nuevo. Una referencia no se usa dos veces con el mismo
 *    responsable (índice único en la base).
 * 4. A los 30 minutos sin atender (en horario de la ciudad, de 7 a 22) se le recuerda; a la hora sube a
 *    Gerencia (correo, campana y la bandeja del superadmin). La salud cuenta pendientes y la más vieja.
 *    C-RECARGA-AVISO-OPERACIONES: sus Gerentes de Operaciones reciben la nueva, la de los 30 minutos y
 *    la de la hora; si sigue pendiente, UNO más (a ellos y al responsable) al abrir el día siguiente.
 * 5. Sin saldo para vender o sin pago móvil, al conductor no le aparece «Ya pagué»: le aparece por qué.
 *    Al responsable (y, sin saldo, a Gerencia) le llega el aviso una vez al día.
 */

export const MINUTOS_RECORDAR = 30;
export const MINUTOS_ESCALAR = 60;
export const HORA_ABRE = 7;
export const HORA_CIERRA = 22;
/** Solicitudes abiertas a la vez por conductor (no llena la bandeja de su Gerente). */
export const MAX_PENDIENTES_CONDUCTOR = 3;
export const PREFIJO_CAPTURA = 'recarga-pm/';

export type MotivoNoDisponible =
  'servicio_apagado' | 'sin_responsable' | 'sin_pago_movil' | 'sin_saldo' | 'sin_zona';

export type FilaRecarga = {
  id: string;
  conductor_id: string;
  zona_id: string;
  agente_id: string;
  monto: number;
  pagado_en: 'USD' | 'VES';
  tasa: number | null;
  tasa_fecha: string | null;
  bs: number | null;
  referencia: string;
  banco_origen: string;
  captura: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  motivo: string | null;
  venta_id: string | null;
  atendida_por: string | null;
  atendida_en: string | null;
  recordada_en: string | null;
  escalada_en: string | null;
  creado_en: string;
  /** C-RECARGA-MONTO-RECIBIDO: lo que llegó (moneda en que pagó) y el saldo acreditado. */
  recibido: number | null;
  acreditado: number | null;
  /** C-RECARGA-SIN-COMPROBANTE: 'gerente' = la escribió el Gerente. */
  origen?: string | null;
};

/** Lo pedido, en la moneda en que pagó y su unidad menor (la misma de `recibido`). */
const pedidoEnSuMoneda = (r: Pick<FilaRecarga, 'pagado_en' | 'monto' | 'bs'>) =>
  r.pagado_en === 'VES' ? Number(r.bs) : Number(r.monto);

const bsEscritos = (centimos: number, idioma: 'es' | 'en' = 'es') =>
  `Bs ${(centimos / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const bancoNombre = (codigo: string) =>
  BANCOS_VENEZUELA.find((b) => b.codigo === codigo)?.nombre ?? codigo;

/** La referencia como la escribe el banco: solo letras y números, en mayúsculas. */
export const normalizarReferencia = (r: string) => r.toUpperCase().replace(/[^A-Z0-9]/g, '');

// ───────────────────────────── Quién recibe las recargas ─────────────────────────────

/**
 * El responsable de recargas de una ciudad: el que eligió el equipo en el ajuste de la ciudad (si sigue
 * activo y es de esa ciudad); si no, el Gerente de Zona de la ciudad (su panel de venta). Null = nadie.
 */
export async function responsableDe(db: D1Database, zonaId: string): Promise<Agente | null> {
  const elegido = await db
    .prepare(
      `SELECT ${COLUMNAS_AGENTE} FROM agentes_ciudad c JOIN agentes a ON a.id = c.recargas_agente_id
        WHERE c.zona_id = ?1 AND a.zona_id = ?1 AND a.estado = 'activo'`,
    )
    .bind(zonaId)
    .first<Agente>();
  if (elegido) return elegido;
  // C-RECARGA-VARIAS-CIUDADES: el Gerente tiene UN panel y UNA caja aunque dirija varias ciudades. Se
  // busca por su cargo en esta ciudad, y se devuelve mirando a esta ciudad (sus reglas y sus topes).
  const deZona = await db
    .prepare(
      `SELECT ${COLUMNAS_AGENTE} FROM gerentes_zona g JOIN agentes a ON a.usuario_id = g.usuario_id
        WHERE g.zona_id = ?1 AND g.fin_en IS NULL AND a.estado = 'activo'
        ORDER BY (a.zona_id = g.zona_id) DESC, g.inicio_en, a.creado_en LIMIT 1`,
    )
    .bind(zonaId)
    .first<Agente>();
  return deZona ? { ...deZona, zona_id: zonaId } : null;
}

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE: el pago móvil al que le paga el conductor (el de quien atiende y, si no
 * tiene, el del Gerente de Zona) y a nombre de quién. Una sola pieza con la tarjeta de Driver.
 */
async function pagoMovilDe(db: D1Database, usuarioId: string | null) {
  const pm = await pagoMovilDeQuienAtiende(db, usuarioId);
  if (!pm) return null;
  return {
    nombre: pm.nombre,
    pagoMovil: {
      banco: pm.banco,
      bancoNombre: bancoNombre(pm.banco),
      telefono: pm.telefono,
      documento: pm.documento,
    },
  };
}

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE: el aviso del panel del Gerente cuando sus conductores no tienen a quién
 * pagarle (ni quien atiende ni el Gerente de Zona cargaron su pago móvil). Solo para el responsable de
 * recargas de una ciudad con el servicio encendido y en un país con pago móvil. «zona» = el Gerente de
 * Zona (lo carga en «Datos para mi equipo»); «operador_atiende» = el Gerente de Operaciones que atiende
 * (lo carga en «Mi perfil»); «operador» = otro de su equipo (se lo pide a su Gerente de Zona).
 */
export type AvisoPagoMovil = 'zona' | 'operador_atiende' | 'operador';
export async function avisoPagoMovilDelPanel(
  db: D1Database,
  a: Agente & { operador?: { id: string } | null },
  pais: string,
): Promise<AvisoPagoMovil | null> {
  if (!usaPagoMovil(pais) || !a.usuario_id) return null;
  const ciudad = await ciudadAgentes(db, a.zona_id);
  if (!ciudad.activo) return null;
  const responsable = await responsableDe(db, a.zona_id);
  if (responsable?.id !== a.id) return null;
  if (await pagoMovilDeQuienAtiende(db, a.usuario_id)) return null;
  if (!a.operador) return 'zona';
  const f = await db
    .prepare('SELECT atiende_operador_id FROM gerente_contacto WHERE usuario_id = ?')
    .bind(a.usuario_id)
    .first<{ atiende_operador_id: string | null }>();
  return f?.atiende_operador_id === a.operador.id ? 'operador_atiende' : 'operador';
}

/** Lo que puede vender ahora el responsable y entre qué montos (centavos de dólar). */
export async function limitesDe(db: D1Database, a: Agente) {
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const cfg = await leerConfigPais(db, ciudad.pais);
  const minimo = ventaMinimaDe(ciudad, cfg);
  const { prepago } = await reglasSaldoDe(db, a.id);
  const saldo = prepago ? Math.max(0, await saldoAgente(db, a.id, 'fondo')) : null;
  const maximo = Math.min(Number(a.tope_venta), cfg.recargaMax, saldo ?? Number.MAX_SAFE_INTEGER);
  return { ciudad, minimo, maximo, prepago, saldo };
}

async function zonaDelConductor(db: D1Database, conductorId: string) {
  const f = await db
    .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
    .bind(conductorId)
    .first<{ zona_id: string | null }>();
  return f?.zona_id ?? null;
}

const vista = (r: FilaRecarga) => ({
  id: r.id,
  monto: Number(r.monto),
  pagadoEn: r.pagado_en,
  tasa: r.tasa == null ? null : Number(r.tasa),
  bs: r.bs == null ? null : Number(r.bs),
  referencia: r.referencia,
  bancoOrigen: r.banco_origen,
  bancoOrigenNombre: bancoNombre(r.banco_origen),
  estado: r.estado,
  motivo: r.motivo,
  creadoEn: r.creado_en,
  atendidaEn: r.atendida_en,
  /** C-RECARGA-SIN-COMPROBANTE: la escribió el Gerente, no el conductor. */
  delGerente: r.origen === 'gerente',
  // C-RECARGA-MONTO-RECIBIDO: `monto` y `bs` son lo PEDIDO. Las de antes de esta función: lo mismo.
  recibido: r.estado === 'aprobada' ? Number(r.recibido ?? pedidoEnSuMoneda(r)) : null,
  acreditado: r.estado === 'aprobada' ? Number(r.acreditado ?? r.monto) : null,
});

/**
 * Lo que ve el conductor en «Mis recargas»: de una aprobada, lo que se le acreditó y lo que llegó de
 * verdad. Se resuelve aquí para que salga bien también en la app que ya tiene instalada.
 */
const vistaConductor = (r: FilaRecarga) => {
  const v = vista(r);
  if (v.acreditado == null) return v;
  return { ...v, monto: v.acreditado, bs: r.pagado_en === 'VES' ? v.recibido : v.bs };
};

/** Lo más que se puede confirmar como llegado en una recarga, según la configuración de su país. */
const maximoRecibido = async (db: D1Database, pais: string) => {
  const pb = (await leerConfigPais(db, pais)).recargaRecibidaMaxPb ?? RECARGA_RECIBIDA_MAX_PB;
  return (r: Pick<FilaRecarga, 'pagado_en' | 'monto' | 'bs'>) =>
    recibidoMaximo(pedidoEnSuMoneda(r), pb);
};

// ───────────────────────────── El conductor ─────────────────────────────

/** Lo que ve el conductor: si puede pedir, a quién le paga, la tasa, los montos y sus solicitudes. */
export async function recargaDelConductor(db: D1Database, conductorId: string) {
  const zona = await zonaDelConductor(db, conductorId);
  const { results } = await db
    .prepare(
      // C-RECARGA-SIN-COMPROBANTE: de las que escribió su Gerente solo ve la acreditada. Las otras traen
      // notas del Gerente (su deuda, su saldo) y él nunca las envió.
      `SELECT * FROM recargas_pago_movil WHERE conductor_id = ? AND (origen IS NULL OR estado = 'aprobada')
        ORDER BY creado_en DESC LIMIT 10`,
    )
    .bind(conductorId)
    .all<FilaRecarga>();
  const recargas = results.map(vistaConductor);
  const nada = (motivo: MotivoNoDisponible) => ({
    disponible: false as const,
    motivo,
    receptor: null,
    tasa: null,
    minimo: 0,
    maximo: 0,
    recargas,
  });
  if (!zona) return nada('sin_zona');
  const ciudad = await ciudadAgentes(db, zona);
  if (!ciudad.activo) return nada('servicio_apagado');
  const a = await responsableDe(db, zona);
  if (!a || a.bloqueado_en) return nada('sin_responsable');
  const pm = await pagoMovilDe(db, a.usuario_id);
  if (!pm) return nada('sin_pago_movil');
  const receptor = { nombre: pm.nombre ?? a.nombre, pagoMovil: pm.pagoMovil };
  const l = await limitesDe(db, a);
  if (l.maximo < l.minimo) return { ...nada('sin_saldo'), receptor };
  const t = await tasaVigente(db, ciudad.pais);
  return {
    disponible: true as const,
    motivo: null,
    receptor,
    tasa: t ? { tasa: t.tasa, fecha: t.fecha } : null,
    minimo: l.minimo,
    maximo: l.maximo,
    recargas,
  };
}

/** «Ya pagué»: la solicitud queda pendiente y le llega al instante al responsable de su ciudad. */
export async function pedirRecarga(
  env: Env,
  db: D1Database,
  conductorId: string,
  p: {
    monto: number;
    pagadoEn: 'USD' | 'VES';
    /** La tasa que vio en su pantalla: si cambió, se le avisa antes de guardar. */
    tasaVista?: number | null;
    referencia: string;
    bancoOrigen: string;
    captura: string;
  },
) {
  const zona = await zonaDelConductor(db, conductorId);
  if (!zona) throw new ErrorDatos('Tu cuenta todavía no tiene ciudad.', undefined, 409);
  const ciudad = await ciudadAgentes(db, zona);
  if (!ciudad.activo)
    throw new ErrorDatos(
      'La recarga con tu Gerente todavía no está encendida en tu ciudad.',
      undefined,
      409,
    );
  const a = await responsableDe(db, zona);
  if (!a || a.bloqueado_en)
    throw new ErrorDatos(
      'Tu ciudad todavía no tiene quién confirme recargas. Escribe a soporte.',
      undefined,
      409,
    );
  if (!(await pagoMovilDe(db, a.usuario_id)))
    throw new ErrorDatos(
      'Tu Gerente todavía no cargó su pago móvil. Escríbele por WhatsApp.',
      undefined,
      409,
    );
  const l = await limitesDe(db, a);
  if (l.maximo < l.minimo)
    throw new ErrorDatos(
      'Tu Gerente no tiene saldo para vender en este momento. No le pagues todavía: ya le avisamos.',
      'saldo',
      409,
    );
  if (!Number.isSafeInteger(p.monto) || p.monto < l.minimo)
    throw new ErrorDatos(
      `La recarga mínima en tu ciudad es de ${dolaresEnPalabras(l.minimo)}.`,
      'monto',
      409,
    );
  if (p.monto > l.maximo)
    throw new ErrorDatos(
      `Lo más que puedes recargar ahora es ${dolaresEnPalabras(l.maximo)}.`,
      'monto',
      409,
    );
  if (p.pagadoEn === 'VES' && ciudad.pais !== 'VE')
    throw new ErrorDatos('Solo en Venezuela se cobra en bolívares.', 'pagadoEn', 422);
  const referencia = normalizarReferencia(p.referencia);
  if (referencia.length < 4 || referencia.length > 30)
    throw new ErrorDatos(
      'Escribe la referencia del pago tal como sale en tu banco.',
      'referencia',
      422,
    );
  if (!BANCOS_VENEZUELA.some((b) => b.codigo === p.bancoOrigen))
    throw new ErrorDatos('Elige el banco desde donde pagaste.', 'bancoOrigen', 422);
  if (!p.captura.startsWith(`${PREFIJO_CAPTURA}${conductorId}/`))
    throw new ErrorDatos('Adjunta la captura del pago.', 'captura', 422);
  let tasa: number | null = null;
  let tasaFecha: string | null = null;
  let bs: number | null = null;
  if (p.pagadoEn === 'VES') {
    const t = await tasaVigente(db, ciudad.pais);
    if (!t)
      throw new ErrorDatos(
        'Todavía no hay tasa del día. Intenta de nuevo en unos minutos.',
        undefined,
        409,
      );
    tasa = t.tasa;
    tasaFecha = t.fecha;
    bs = equivalenteLocal(p.monto, t.tasa);
    if (p.tasaVista != null && Math.abs(p.tasaVista - t.tasa) > 1e-9)
      throw new ErrorDatos(
        'La tasa BCV cambió mientras pagabas. Revisa el monto en bolívares y envíalo de nuevo.',
        'tasa',
        409,
      );
  }
  const abiertas = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM recargas_pago_movil WHERE conductor_id = ? AND estado = 'pendiente'",
    )
    .bind(conductorId)
    .first<{ n: number }>();
  if (Number(abiertas?.n ?? 0) >= MAX_PENDIENTES_CONDUCTOR)
    throw new ErrorDatos(
      'Ya tienes recargas esperando a tu Gerente. Espera a que las confirme.',
      undefined,
      409,
    );
  const id = `rpm-${nuevoId()}`;
  try {
    // C-RECARGA-SIN-COMPROBANTE: si su Gerente ya acreditó ese pago a mano, no entra otra vez.
    const u = await db
      .prepare(
        `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, tasa, tasa_fecha, bs, referencia, banco_origen, captura)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12
          WHERE NOT EXISTS (${mismoPago({ ref: '?13', conductor: '?2', agente: '?4', pais: '?14', bs: '?9' })} AND r.origen = 'gerente')`,
      )
      .bind(
        id,
        conductorId,
        zona,
        a.id,
        p.monto,
        p.pagadoEn,
        tasa,
        tasaFecha,
        bs,
        referencia,
        p.bancoOrigen,
        p.captura,
        sinCeros(referencia),
        ciudad.pais,
      )
      .run();
    if (!u.meta.changes)
      throw new ErrorDatos(
        'Ese pago ya lo registró tu Gerente. Revisa tu saldo y, si no lo ves, escríbele a tu Gerente.',
        'referencia',
        409,
      );
  } catch (e) {
    if (/UNIQUE/i.test(String(e)))
      throw new ErrorDatos(
        'Esa referencia ya se usó con tu Gerente. Revisa el número en tu banco.',
        'referencia',
        409,
      );
    throw e;
  }
  const conductor = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(conductorId)
    .first<{ nombre: string }>();
  if (a.usuario_id)
    await notificar(env, db, a.usuario_id, (i) => ({
      titulo: i === 'es' ? 'Recarga por confirmar' : 'Top-up to confirm',
      cuerpo:
        i === 'es'
          ? `${conductor?.nombre ?? 'Un conductor'} dice que te pagó ${dolaresEnPalabras(p.monto)} por pago móvil. Revisa tu banco y confírmalo.`
          : `${conductor?.nombre ?? 'A driver'} says they paid you $${(p.monto / 100).toFixed(2)} by mobile payment. Check your bank and confirm it.`,
      canal: 'dinero',
      datos: { tipo: 'recarga_pago_movil', ruta: '/es/gerente?vista=recargas' },
    })).catch((e: unknown) => console.error('recargas: aviso al responsable', String(e)));
  // Con el servicio de avisos lento, el conductor no espera: su solicitud ya quedó guardada.
  const aOperaciones = avisarNueva(env, db, id);
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(aOperaciones);
  else await aOperaciones;
  return vista((await filaRecarga(db, id))!);
}

/** C-RECARGA-AVISO-OPERACIONES: la solicitud nueva también les llega a sus Gerentes de Operaciones. */
async function avisarNueva(env: Env, db: D1Database, id: string) {
  const r = await db
    .prepare(
      `SELECT ${DATOS_AVISO_RECARGA} FROM recargas_pago_movil r JOIN agentes a ON a.id = r.agente_id
         JOIN usuarios u ON u.id = r.conductor_id LEFT JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?`,
    )
    .bind(id)
    .first<RecargaPorAvisar>()
    .catch((e: unknown) => {
      console.error('recargas: aviso nuevo a operaciones', String(e));
      return null;
    });
  if (r) await avisarOperaciones(env, db, 'nueva', [r]);
}

export const filaRecarga = (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM recargas_pago_movil WHERE id = ?').bind(id).first<FilaRecarga>();

// ───────────────────────────── El responsable ─────────────────────────────

/** La bandeja «Recargas por confirmar»: lo pendiente (lo más viejo arriba) y lo último atendido. */
export async function bandejaRecargas(db: D1Database, agenteId: string, esOperador = false) {
  const [pendientes, atendidas] = await db.batch([
    db
      .prepare(
        `SELECT r.*, u.nombre AS conductor, u.telefono,
                (SELECT z.nombre FROM zonas z WHERE z.id = r.zona_id) AS ciudad,
                -- C-RECARGA-SIN-COMPROBANTE: ¿el Gerente ya acreditó a mano un pago igual de este conductor?
                (${recargaDelGerenteParecida({ conductor: 'r.conductor_id', monto: 'r.monto' })} AND g.id <> r.id LIMIT 1) AS parecida
           FROM recargas_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
          WHERE r.agente_id = ?1 AND r.estado = 'pendiente' AND (?2 = 0 OR r.origen IS NULL) ORDER BY r.creado_en LIMIT 100`,
      )
      .bind(agenteId, esOperador ? 1 : 0),
    db
      .prepare(
        `SELECT r.*, u.nombre AS conductor, u.telefono,
                (SELECT z.nombre FROM zonas z WHERE z.id = r.zona_id) AS ciudad
           FROM recargas_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
          WHERE r.agente_id = ? AND r.estado <> 'pendiente' ORDER BY r.atendida_en DESC LIMIT 30`,
      )
      .bind(agenteId),
  ]);
  const conPersona = (
    r: FilaRecarga & { conductor: string; telefono: string | null; ciudad?: string | null },
  ) => ({
    ...vista(r),
    conductor: r.conductor,
    conductorId: r.conductor_id,
    telefonoFinal: (r.telefono ?? '').replace(/\D/g, '').slice(-4),
    // C-TARJETA-POR-CASO: la ciudad de este agente (cada agente atiende una).
    ciudad: r.ciudad ?? null,
  });
  type Con = FilaRecarga & {
    conductor: string;
    telefono: string | null;
    ciudad?: string | null;
    parecida?: string | null;
  };
  const esperan = (pendientes?.results ?? []) as Con[];
  // Todas son de la ciudad de este agente. Sin pendientes no se lee la configuración.
  const maximo = esperan[0]
    ? await maximoRecibido(db, (await ciudadAgentes(db, esperan[0].zona_id)).pais)
    : null;
  return {
    pendientes: esperan.map((r) => ({
      ...conPersona(r),
      recibidoMax: maximo?.(r) ?? null,
      parecida: r.parecida ?? null,
    })),
    atendidas: ((atendidas?.results ?? []) as Con[]).map(conPersona),
  };
}

export async function contarPendientes(db: D1Database, agenteId: string) {
  const f = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM recargas_pago_movil WHERE agente_id = ? AND estado = 'pendiente'",
    )
    .bind(agenteId)
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

/**
 * «Sí llegó»: acredita con la venta de saldo de siempre. La venta lleva el id de la recarga: dos
 * toques (o el responsable y Gerencia a la vez) acreditan UNA sola vez.
 *
 * C-RECARGA-MONTO-RECIBIDO (24 dic 2026, caso real de Valencia): `recibido` es lo que llegó de verdad,
 * en la moneda en que pagó (céntimos de bolívar o centavos de dólar); sin él, llegó lo pedido. Se
 * acredita lo recibido a la tasa que quedó FIJADA al pedir, hacia abajo al centavo. En la recarga queda
 * lo de la venta que de verdad se hizo, aunque dos personas confirmen montos distintos a la vez.
 */
export async function aprobarRecarga(
  env: Env,
  db: D1Database,
  panel: Agente,
  id: string,
  p: {
    autorId: string;
    ip?: string;
    recibido?: number;
    /** Llegó menos de lo pedido y quien confirma lo aceptó aparte (un cero que falta no pasa solo). */
    confirmaMenos?: boolean;
    /** Los topes propios de quien confirma, con el saldo que de verdad se va a acreditar. */
    revisarMonto?: (monto: number) => Promise<void>;
  },
) {
  const r = await filaRecarga(db, id);
  if (!r || r.agente_id !== panel.id)
    throw new ErrorDatos('Esa recarga no está en tu bandeja.', undefined, 404);
  exigirSuGerente(r, panel);
  // C-RECARGA-VARIAS-CIUDADES: la venta es de la ciudad donde se pidió, no de la que mira el panel.
  const a: Agente = { ...panel, zona_id: r.zona_id };
  if (r.estado === 'rechazada')
    throw new ErrorDatos('Esa recarga ya la marcaste como no llegó.', undefined, 409);
  // La venta ya está hecha (otro toque, o el guardado de abajo falló): se termina de cerrar con ella.
  const { viva, idem } = await ventaDeRecarga(db, r);
  if (viva) return cerrar(db, a, r, (await reciboDeVenta(db, a.id, viva))!, p.autorId);
  // C-BORRADO-RECARGAS: nunca se acredita saldo a una cuenta que ya no existe.
  if (r.estado === 'pendiente' && (await cuentaBorrada(db, r.conductor_id)))
    throw new ErrorDatos(
      'La cuenta de ese conductor ya no existe. No se acreditó nada: escríbele a Gerencia para devolverle el pago.',
      undefined,
      409,
    );
  const pedido = pedidoEnSuMoneda(r);
  // C-RECARGA-SIN-COMPROBANTE: la que escribió el Gerente se acredita por lo escrito y con el permiso puesto.
  if (r.origen === 'gerente') await exigirRecargaDelGerente(db, r, p.recibido ?? pedido, pedido);
  const { recibido, monto } = await montoRecibido(
    db,
    a,
    r,
    p.recibido ?? pedido,
    p.confirmaMenos ?? false,
  );
  await p.revisarMonto?.(monto);
  const enBs = r.pagado_en === 'VES';
  const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
  const recibo = await venderSaldo(env, db, a, {
    conductorId: r.conductor_id,
    monto,
    idem,
    medio: 'pago_movil',
    cobradoEn: r.pagado_en,
    deRecarga: {
      id: r.id,
      tasa: r.tasa,
      fecha: r.tasa_fecha,
      bs: enBs ? recibido : null,
      nota:
        recibido === pedido
          ? undefined
          : {
              es: `Pediste ${usd(Number(r.monto))} y llegaron ${enBs ? bsEscritos(recibido) : usd(recibido)}: se acreditó lo que llegó.`,
              en: `You asked for ${usd(Number(r.monto))} and ${enBs ? bsEscritos(recibido, 'en') : usd(recibido)} arrived: we credited what arrived.`,
            },
    },
    ip: p.ip,
  });
  return cerrar(db, a, r, recibo, p.autorId);
}

type Recibo = Awaited<ReturnType<typeof venderSaldo>>;

/** Lo que se guarda sale de la venta hecha, no de este toque. */
async function cerrar(db: D1Database, a: Agente, r: FilaRecarga, recibo: Recibo, autorId: string) {
  // `nueva`: este toque fue el que la aprobó (el segundo toque no firma ni avisa otra vez).
  const nueva = await cerrarConVenta(db, r, recibo.ventaId, autorId);
  const fila = (await filaRecarga(db, r.id))!;
  // La venta se anuló mientras tanto: la recarga sigue esperando.
  if (fila.estado !== 'aprobada')
    throw new ErrorDatos(
      'Esa recarga cambió. Actualiza la lista y revísala de nuevo.',
      undefined,
      409,
    );
  return { recarga: vista(fila), recibo, nueva };
}

/** Lo que llegó y el saldo que da, dentro del límite de desviación, la venta mínima y el máximo. */
async function montoRecibido(
  db: D1Database,
  a: Agente,
  r: FilaRecarga,
  recibido: number,
  confirmaMenos: boolean,
) {
  if (!Number.isSafeInteger(recibido) || recibido <= 0)
    throw new ErrorDatos('Escribe el monto que llegó a tu banco.', 'recibido', 422);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  const tope = (await maximoRecibido(db, ciudad.pais))(r);
  if (recibido > tope)
    throw new ErrorDatos(
      `Ese monto es mucho más alto que el que reportó el conductor: lo más que puedes confirmar aquí es ${r.pagado_en === 'VES' ? bsEscritos(tope) : dolaresEnPalabras(tope)}. Revisa los ceros. Si de verdad llegó tanto, escríbele a Divoox.`,
      'recibido',
      409,
    );
  const monto = acreditadoPorRecibido({ pagadoEn: r.pagado_en, tasa: r.tasa }, recibido);
  if (monto == null) throw new ErrorDatos('El monto no es válido.', 'recibido', 409);
  const cfg = await leerConfigPais(db, ciudad.pais);
  const minimo = ventaMinimaDe(ciudad, cfg);
  if (monto < minimo)
    throw new ErrorDatos(
      `Lo que llegó alcanza para ${dolaresEnPalabras(monto)} de saldo y la recarga mínima en tu ciudad es de ${dolaresEnPalabras(minimo)}. No se acreditó nada: pídele al conductor que te mande lo que falta y confirma con el total que llegó.`,
      'recibido',
      409,
    );
  const maximo = Math.min(Number(a.tope_venta), cfg.recargaMax);
  if (monto > maximo)
    throw new ErrorDatos(
      `Lo que llegó equivale a ${dolaresEnPalabras(monto)} de saldo y el máximo por venta es de ${dolaresEnPalabras(maximo)}. No se acreditó nada: escríbele a Divoox para que te suba el tope.`,
      'recibido',
      409,
    );
  // Menos de lo pedido puede ser un cero que falta: se confirma aparte.
  if (monto < Number(r.monto) && !confirmaMenos)
    throw new ErrorDatos(
      `Llegó menos de lo pedido: se acreditan ${dolaresEnPalabras(monto)} en vez de ${dolaresEnPalabras(Number(r.monto))}. Revisa los ceros. Si es lo que llegó, marca que lo confirmas.`,
      'confirmaMenos',
      409,
    );
  return { recibido, monto };
}

/** La cuenta se borró: no recibe saldo. */
export async function cuentaBorrada(db: D1Database, usuarioId: string) {
  const u = await db
    .prepare('SELECT clave_hash FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ clave_hash: string }>();
  return !u || u.clave_hash === 'borrada';
}

/** «No llegó»: con su motivo. El conductor lo ve y puede corregir y enviar de nuevo. */
export async function rechazarRecarga(
  env: Env,
  db: D1Database,
  a: Pick<Agente, 'id'>,
  id: string,
  p: { motivo: string; autorId: string },
) {
  const motivo = p.motivo.trim();
  if (motivo.length < 3)
    throw new ErrorDatos(
      'Escribe por qué no llegó, para que el conductor lo corrija.',
      'motivo',
      422,
    );
  const r = await filaRecarga(db, id);
  if (!r || r.agente_id !== a.id)
    throw new ErrorDatos('Esa recarga no está en tu bandeja.', undefined, 404);
  exigirSuGerente(r, a);
  // «Sí llegó» a la vez: con la venta hecha no se rechaza, se termina de aprobar.
  const yaAcreditada = async () => {
    const { viva } = await ventaDeRecarga(db, r);
    if (viva) await cerrarConVenta(db, r, viva);
    if (viva || (await filaRecarga(db, id))?.estado === 'aprobada')
      throw new ErrorDatos('Esa recarga ya quedó aprobada y el saldo acreditado.', undefined, 409);
  };
  await yaAcreditada();
  if (!(await rechazarSinVenta(db, r, { motivo: motivo.slice(0, 200), autorId: p.autorId }))) {
    await yaAcreditada();
    return vista((await filaRecarga(db, id))!);
  }
  // C-RECARGA-SIN-COMPROBANTE: el conductor nunca la envió: no se le pide que la corrija.
  if (r.origen === 'gerente') return vista((await filaRecarga(db, id))!);
  // C-MOTIVO-SIN-DOBLE-PUNTO: el motivo trae su punto; la frase no le suma otro.
  const enFrase = motivoEnFrase(motivo);
  await notificar(env, db, { id: r.conductor_id, app: 'repartidor' }, (i) => ({
    titulo: i === 'es' ? 'No se encontró tu pago' : 'Your payment was not found',
    cuerpo:
      i === 'es'
        ? `Tu Gerente no encontró el pago de ${dolaresEnPalabras(Number(r.monto))}: ${enFrase} Corrígelo y envíalo de nuevo.`
        : `Your Manager could not find the payment of $${(Number(r.monto) / 100).toFixed(2)}: ${enFrase} Fix it and send it again.`,
    canal: 'dinero',
  })).catch((e: unknown) => console.error('recargas: aviso de no llegó', String(e)));
  return vista((await filaRecarga(db, id))!);
}

/** La captura del pago, solo para el responsable de esa recarga (o el equipo). */
export async function capturaDeRecarga(db: D1Database, id: string, agenteId: string | null) {
  const r = await filaRecarga(db, id);
  if (!r || (agenteId !== null && r.agente_id !== agenteId)) return null;
  return r.captura;
}

// ───────────────────────────── Gerencia ─────────────────────────────

/** Lo que subió a Gerencia (o lleva más de una hora) en todas las ciudades. */
export async function recargasParaGerencia(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.*, u.nombre AS conductor, a.nombre AS responsable, z.nombre AS ciudad, z.pais,
              (${recargaDelGerenteParecida({ conductor: 'r.conductor_id', monto: 'r.monto' })} AND g.id <> r.id LIMIT 1) AS parecida
         FROM recargas_pago_movil r
         JOIN usuarios u ON u.id = r.conductor_id JOIN agentes a ON a.id = r.agente_id JOIN zonas z ON z.id = r.zona_id
        WHERE r.estado = 'pendiente' AND (r.escalada_en IS NOT NULL OR r.creado_en <= datetime('now', ?))
        ORDER BY r.creado_en LIMIT 100`,
    )
    .bind(`-${MINUTOS_ESCALAR} minutes`)
    .all<DeGerencia & { pais: string; parecida: string | null }>();
  const maximos = new Map<string, Awaited<ReturnType<typeof maximoRecibido>>>();
  for (const pais of new Set(results.map((r) => r.pais)))
    maximos.set(pais, await maximoRecibido(db, pais));
  return results.map((r) => ({
    ...vistaGerencia(r),
    recibidoMax: maximos.get(r.pais)?.(r) ?? null,
    parecida: r.parecida,
  }));
}

type DeGerencia = FilaRecarga & { conductor: string; responsable: string; ciudad: string };
const vistaGerencia = (r: DeGerencia) => ({
  ...vista(r),
  conductor: r.conductor,
  responsable: r.responsable,
  agenteId: r.agente_id,
  ciudad: r.ciudad,
});

/** «Últimas atendidas» de todas las ciudades, para Gerencia: lo pedido y lo que llegó. */
export async function recargasAtendidas(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.*, u.nombre AS conductor, a.nombre AS responsable, z.nombre AS ciudad FROM recargas_pago_movil r
         JOIN usuarios u ON u.id = r.conductor_id JOIN agentes a ON a.id = r.agente_id JOIN zonas z ON z.id = r.zona_id
        WHERE r.atendida_en IS NOT NULL ORDER BY r.atendida_en DESC LIMIT 30`,
    )
    .all<DeGerencia>();
  return results.map(vistaGerencia);
}

/** Gerencia confirma en nombre del responsable (con SU saldo para vender y su registro). */
export async function agenteDeRecarga(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT ${COLUMNAS_AGENTE} FROM recargas_pago_movil r JOIN agentes a ON a.id = r.agente_id WHERE r.id = ?`,
    )
    .bind(id)
    .first<Agente>();
}

/** Para la salud: cuántas esperan y cuántos minutos lleva la más vieja. Solo lee. */
export async function contadorRecargas(db: D1Database) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n, CAST((julianday('now') - julianday(MIN(creado_en))) * 1440 AS INTEGER) AS min
         FROM recargas_pago_movil WHERE estado = 'pendiente'`,
    )
    .first<{ n: number; min: number | null }>();
  return { pendientes: Number(f?.n ?? 0), masViejaMin: f?.min == null ? null : Number(f.min) };
}

// ───────────────────────────── El reloj ─────────────────────────────

const enHorario = (tz: string, ahora: Date) => {
  const h = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(
      ahora,
    ),
  );
  return h >= HORA_ABRE && h < HORA_CIERRA;
};

async function admins(db: D1Database) {
  const { results } = await db
    .prepare("SELECT id FROM usuarios WHERE rol = 'admin' AND activo = 1 LIMIT 20")
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

/**
 * C-RECARGA-AVISO-OPERACIONES: lo que ya se avisó ayer (o antes) y sigue pendiente recibe UN
 * recordatorio más al abrir el día, al responsable y a operaciones, todas las suyas en un solo aviso.
 * La marca por recarga va en `recargas_pm_avisos` (sin columna nueva): nunca se repite.
 */
async function recordarAlDiaSiguiente(env: Env, db: D1Database, ahora: Date) {
  const { results } = await db
    .prepare(
      `SELECT ${DATOS_AVISO_RECARGA}, r.escalada_en
         FROM recargas_pago_movil r JOIN agentes a ON a.id = r.agente_id JOIN usuarios u ON u.id = r.conductor_id
         LEFT JOIN zonas z ON z.id = r.zona_id
        WHERE r.estado = 'pendiente' AND r.escalada_en IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM recargas_pm_avisos v
                           WHERE v.agente_id = r.agente_id AND v.tipo = 'siguiente:' || r.id AND v.dia = '')
        ORDER BY r.creado_en LIMIT 100`,
    )
    .all<RecargaPorAvisar & { escalada_en: string }>();
  const porAgente = new Map<string, RecargaPorAvisar[]>();
  for (const r of results) {
    const tz = r.zona_horaria || 'America/Caracas';
    if (!enHorario(tz, ahora) || r.escalada_en >= cortesLocales(tz, ahora).desdeDia) continue;
    porAgente.set(r.agente_id, [...(porAgente.get(r.agente_id) ?? []), r]);
  }
  // Se marca y se envía agente por agente: si la vuelta se corta, nadie queda marcado sin su aviso.
  for (const candidatas of porAgente.values()) {
    const suyas: RecargaPorAvisar[] = [];
    for (const r of candidatas) {
      const marca = await db
        .prepare(
          "INSERT OR IGNORE INTO recargas_pm_avisos (agente_id, tipo, dia) VALUES (?, 'siguiente:' || ?, '')",
        )
        .bind(r.agente_id, r.id)
        .run();
      if (marca.meta.changes) suyas.push(r);
    }
    if (!suyas.length) continue;
    const usuario = suyas[0]?.usuario_id;
    if (usuario)
      await notificar(env, db, usuario, (i) =>
        avisoRecargas(i, 'dia_siguiente', suyas, ahora),
      ).catch((e: unknown) => console.error('recargas: recordatorio del día siguiente', String(e)));
    await avisarOperaciones(env, db, 'dia_siguiente', suyas, ahora);
  }
}

/**
 * Cada vuelta: recuerda a los 30 minutos y sube a Gerencia a la hora, en horario de la ciudad. La
 * marca se pone en la MISMA sentencia que decide: nunca sale dos veces.
 */
export async function vigilarRecargas(env: Env, db: D1Database, ahora = new Date()) {
  // Antes de la pasada: lo que hoy se avisa por primera vez no recibe además el del día siguiente.
  await recordarAlDiaSiguiente(env, db, ahora).catch((e: unknown) =>
    console.error('recargas: recordatorio del día siguiente', String(e)),
  );
  const { results } = await db
    .prepare(
      `SELECT ${DATOS_AVISO_RECARGA}, r.zona_id, r.recordada_en, r.escalada_en, a.nombre
         FROM recargas_pago_movil r JOIN agentes a ON a.id = r.agente_id JOIN usuarios u ON u.id = r.conductor_id
         LEFT JOIN zonas z ON z.id = r.zona_id
        WHERE r.estado = 'pendiente' AND r.creado_en <= datetime('now', ?)
          AND (r.recordada_en IS NULL OR (r.escalada_en IS NULL AND r.creado_en <= datetime('now', ?)))
        ORDER BY r.creado_en LIMIT 50`,
    )
    .bind(`-${MINUTOS_RECORDAR} minutes`, `-${MINUTOS_ESCALAR} minutes`)
    .all<
      RecargaPorAvisar & {
        zona_id: string;
        recordada_en: string | null;
        escalada_en: string | null;
        nombre: string;
      }
    >();
  let recordadas = 0;
  let escaladas = 0;
  const horario = new Map<string, boolean>();
  for (const r of results) {
    if (!horario.has(r.zona_id))
      horario.set(r.zona_id, enHorario(await zonaHorariaDe(db, r.zona_id), ahora));
    if (!horario.get(r.zona_id)) continue;
    const minutos = (Date.now() - Date.parse(`${r.creado_en.replace(' ', 'T')}Z`)) / 60_000;
    if (minutos >= MINUTOS_ESCALAR && !r.escalada_en) {
      const u = await db
        .prepare(
          `UPDATE recargas_pago_movil SET escalada_en = datetime('now'), recordada_en = COALESCE(recordada_en, datetime('now'))
            WHERE id = ? AND estado = 'pendiente' AND escalada_en IS NULL`,
        )
        .bind(r.id)
        .run();
      if (!u.meta.changes) continue;
      escaladas++;
      for (const id of await admins(db))
        await notificar(env, db, id, (i) => ({
          titulo:
            i === 'es' ? 'Recarga sin confirmar hace una hora' : 'Top-up unconfirmed for an hour',
          cuerpo:
            i === 'es'
              ? `${r.conductor} espera una recarga de ${dolaresEnPalabras(Number(r.monto))}. ${r.nombre} no la ha confirmado.`
              : `${r.conductor} is waiting for a $${(Number(r.monto) / 100).toFixed(2)} top-up. ${r.nombre} has not confirmed it.`,
          canal: 'dinero',
          datos: { tipo: 'recarga_pago_movil_gerencia', ruta: '/panel/agents' },
        })).catch((e: unknown) => console.error('recargas: aviso a Gerencia', String(e)));
      await avisarOperaciones(env, db, 'una_hora', [r], ahora);
      continue;
    }
    if (!r.recordada_en) {
      const u = await db
        .prepare(
          `UPDATE recargas_pago_movil SET recordada_en = datetime('now') WHERE id = ? AND estado = 'pendiente' AND recordada_en IS NULL`,
        )
        .bind(r.id)
        .run();
      if (!u.meta.changes) continue;
      recordadas++;
      if (r.usuario_id)
        await notificar(env, db, r.usuario_id, (i) =>
          avisoRecargas(i, 'media_hora', [r], ahora),
        ).catch((e: unknown) => console.error('recargas: recordatorio', String(e)));
      await avisarOperaciones(env, db, 'media_hora', [r], ahora);
    }
  }
  return { recordadas, escaladas };
}

/**
 * Una vez al día por responsable: sin saldo para vender (a él y a Gerencia) o sin pago móvil cargado
 * (a él: «Carga tu pago móvil para recibir recargas»). Solo en ciudades con el servicio encendido.
 */
export async function avisosDeRecargas(env: Env, db: D1Database, ahora = new Date()) {
  const { results } = await db
    .prepare('SELECT zona_id FROM agentes_ciudad WHERE activo = 1 LIMIT 100')
    .all<{ zona_id: string }>();
  let avisos = 0;
  for (const { zona_id } of results) {
    const a = await responsableDe(db, zona_id);
    if (!a?.usuario_id) continue;
    const pm = await pagoMovilDe(db, a.usuario_id);
    const l = pm ? await limitesDe(db, a) : null;
    const tipo = !pm ? 'sin_pago_movil' : l && l.maximo < l.minimo ? 'sin_saldo' : null;
    if (!tipo) continue;
    const { dia } = cortesLocales(await zonaHorariaDe(db, zona_id), ahora);
    const r = await db
      .prepare('INSERT OR IGNORE INTO recargas_pm_avisos (agente_id, tipo, dia) VALUES (?, ?, ?)')
      .bind(a.id, tipo, dia)
      .run();
    if (!r.meta.changes) continue;
    avisos++;
    const usuario = a.usuario_id;
    await notificar(env, db, usuario, (i) =>
      tipo === 'sin_pago_movil'
        ? {
            titulo:
              i === 'es'
                ? 'Carga tu pago móvil para recibir recargas'
                : 'Add your mobile payment to receive top-ups',
            cuerpo:
              i === 'es'
                ? 'Tus conductores no ven a dónde pagarte. Cárgalo en tu panel, en «Datos para mi equipo».'
                : 'Your drivers cannot see where to pay you. Add it in your panel, under “Details for my team.”',
            canal: 'dinero',
          }
        : {
            titulo:
              i === 'es' ? 'Te quedaste sin saldo para vender' : 'You are out of balance to sell',
            cuerpo:
              i === 'es'
                ? 'Tus conductores no pueden recargar contigo hasta que Divoox te recargue el saldo para vender.'
                : 'Your drivers cannot top up with you until Divoox reloads your balance to sell.',
            canal: 'dinero',
          },
    ).catch((e: unknown) => console.error('recargas: aviso diario', String(e)));
    if (tipo === 'sin_saldo')
      for (const id of await admins(db))
        await notificar(env, db, id, (i) => ({
          titulo:
            i === 'es'
              ? 'Un Gerente se quedó sin saldo para vender'
              : 'A Manager ran out of balance to sell',
          cuerpo:
            i === 'es'
              ? `${a.nombre} no tiene saldo para vender: sus conductores no pueden recargar por pago móvil.`
              : `${a.nombre} has no balance to sell: their drivers cannot top up by mobile payment.`,
          canal: 'dinero',
          datos: { tipo: 'gerente_sin_saldo', ruta: '/panel/agents' },
        })).catch((e: unknown) => console.error('recargas: aviso a Gerencia sin saldo', String(e)));
  }
  return { avisos };
}

export const TAREA_RECARGAS_VIGILAR = {
  nombre: 'recargas_pago_movil',
  critica: false,
  // De fondo: el recordatorio es a los 30 minutos; no le come el turno a las periódicas.
  fondo: true,
  escriturasEsperadas: 100,
  correr: (env: Env, db: D1Database) => vigilarRecargas(env, db),
};

export const TAREA_RECARGAS_AVISOS = {
  nombre: 'recargas_pago_movil_avisos',
  critica: false,
  cada: 'hora' as const,
  escriturasEsperadas: 50,
  correr: (env: Env, db: D1Database) => avisosDeRecargas(env, db),
};
