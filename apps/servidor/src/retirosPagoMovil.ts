import {
  BANCOS_VENEZUELA,
  bancoVenezuela,
  equivalenteLocal,
  exigeReferenciaPagoMovil,
  referenciaPagoMovilCompleta,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import {
  avisarFaltaFondo,
  bsTexto,
  fondoBsDelGerente,
  sqlFondoBsDisponible,
} from './fondoBsGerente';
import { notificar } from './notificaciones';
import { sqlRetirable } from './retirable';
import { tasaVigente } from './rutas/tasasReferencia';
import { cuentaDeConductor } from './saldoConductores';
import { ErrorDatos } from './validar';
import type { Agente } from './agentes';
import { type CambioRetiro, cambiosDeRetiros } from './retirosPagoMovilCambios';

/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026, orden de Richard) — todos los países sin retiro por Stripe (hoy
 * Venezuela; EE. UU. sigue con Stripe Connect). El conductor pide retirar sus ganancias a su pago
 * móvil; el Gerente de Zona de SU zona le transfiere, adjunta la captura y lo marca pagado. Es el
 * retiro asistido de las billeteras con red de agentes [DOC] (ficha del Agente Divoox:
 * docs/investigaciones-rea/2026-11-18-agente-divoox-redes-de-agentes.md).
 *
 * El dinero se mueve SOLO con sentencias únicas y disparadores (esquemaRetirosPagoMovil.ts):
 * - pedir APARTA el monto de las ganancias en la misma sentencia, y solo si alcanzan; el índice
 *   único deja UN retiro por pagar a la vez por conductor (no hay doble retiro);
 * - pagar es UN UPDATE que solo entra si el retiro sigue por pagar, es de la zona del Gerente y la
 *   captura existe y es de ese retiro (no hay doble pago: el segundo «pagado» no cambia nada);
 * - el conductor NO puede cancelarlo (el Gerente pudo haber transferido ya); solo el equipo lo anula,
 *   con motivo, y el disparador devuelve el monto una sola vez.
 */

/** Plazo que se le promete al conductor; pasado esto el superadmin lo ve en rojo. */
export const HORAS_RETIRO_PAGO_MOVIL = 72;
/** Lo menos que se retira de una vez (1 dólar). */
export const RETIRO_PAGO_MOVIL_MINIMO = 100;
/** Lo más que se retira de una vez (500 dólares), por si una cuenta robada intenta vaciar todo. */
export const RETIRO_PAGO_MOVIL_MAXIMO = 50_000;

const ahoraSql = "datetime('now')";
// C-RETIRO-SOLO-GANANCIAS: solo lo ganado en carreras se cobra en efectivo (nunca bonos ni premios).
const SQL_GANANCIAS = `(${sqlRetirable('?1')})`;

export { retiraConGerente, saludRetirosPagoMovil } from './retirosPagoMovilSalud';
import { retiraConGerente } from './retirosPagoMovilSalud';

const soloCifras = (x: string) => x.replace(/\D/g, '');

/**
 * C-RETIRO-REVISION-APARTADO (8 dic 2026, orden de Richard vía la sesión del Panel del Gerente): un
 * retiro de una cuenta de revisión de las tiendas (tabla `revisores` o la variable CORREOS_REVISOR)
 * se ACEPTA con las mismas reglas que cualquier otro (C-REVISOR-SIN-TRATO-ESPECIAL: sin Gerente en su
 * zona tampoco puede pedirlo), pero queda APARTADO:
 * nunca llega a la bandeja de un Gerente real, ningún Gerente lo puede pagar y el superadmin lo ve
 * marcado «Revisión de tiendas», sin rojo, para anularlo. `extra` es la lista JSON de la variable.
 */
export const sqlDeRevision = (u: string, extra: string) =>
  `(EXISTS (SELECT 1 FROM revisores rv WHERE lower(rv.correo) = lower(${u}.correo))
    OR lower(${u}.correo) IN (SELECT lower(value) FROM json_each(${extra})))`;

/**
 * C-FALTA-FONDO-CIUDAD: los retiros (alias `r`, su conductor `u`) que un Gerente puede pagar: ni de
 * cuentas de prueba ni apartados por revisión (C-RETIRO-REVISION-APARTADO). La usa el aviso «Falta
 * cargar fondo», para que quien cuenta lo que falta no tenga que saber de las cuentas de revisión.
 */
export const sqlRetiroQueGerentePuedePagar = (extra: string) =>
  `COALESCE(u.es_prueba, 0) = 0 AND NOT ${sqlDeRevision('u', extra)}`;

/** Los correos de la variable CORREOS_REVISOR como lista JSON (para `json_each`). */
export const correosRevisorExtra = (env: { CORREOS_REVISOR?: string }) =>
  JSON.stringify(
    (env.CORREOS_REVISOR ?? '')
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean),
  );

/** Banco, cédula y celular del pago móvil, ya limpios. Lanza 422 con la casilla que falla. */
export function datosPagoMovil(
  pais: string,
  d: { banco: string; cedula: string; telefono: string },
): { banco: string; cedula: string; telefono: string } {
  const banco = d.banco.trim();
  if (pais === 'VE') {
    if (!bancoVenezuela(banco))
      throw new ErrorDatos('Elige el banco de tu pago móvil.', 'banco', 422);
  } else if (banco.length < 2) throw new ErrorDatos('Escribe el nombre de tu banco.', 'banco', 422);
  const limpia = d.cedula
    .trim()
    .replace(/[.\s-]/g, '')
    .toUpperCase();
  if (!/^[VEJGP]?\d{6,9}$/.test(limpia))
    throw new ErrorDatos('Revisa la cédula: una letra y de 6 a 9 números.', 'cedula', 422);
  const letra = /^[VEJGP]/.test(limpia) ? limpia.slice(0, 1) : 'V';
  const cedula = `${letra}-${soloCifras(limpia)}`;
  let telefono = soloCifras(d.telefono);
  if (pais === 'VE') {
    telefono = telefono.replace(/^58(?=4\d{9}$)/, '0');
    if (!/^04\d{9}$/.test(telefono))
      throw new ErrorDatos(
        'Revisa el celular del pago móvil: once números que empiezan por 04.',
        'telefono',
        422,
      );
    telefono = `${telefono.slice(0, 4)}-${telefono.slice(4)}`;
  } else if (telefono.length < 7 || telefono.length > 15)
    throw new ErrorDatos('Revisa el celular del pago móvil.', 'telefono', 422);
  return { banco, cedula, telefono };
}

type FilaRetiro = {
  id: string;
  conductor_id: string;
  zona_id: string;
  pais: string;
  moneda: string;
  monto: number;
  banco: string;
  cedula: string;
  telefono: string;
  estado: string;
  agente_id: string | null;
  captura: string | null;
  referencia: string;
  pago_tasa: number | null;
  pago_monto_local: number | null;
  motivo: string;
  pagado_en: string | null;
  cerrado_en: string | null;
  creado_en: string;
  horas: number;
  monto_captura: number | null;
  revision: string | null;
};
const COLUMNAS = `r.id, r.conductor_id, r.zona_id, r.pais, r.moneda, r.monto, r.banco, r.cedula, r.telefono,
  r.estado, r.agente_id, r.captura, r.referencia, r.pago_tasa, r.pago_monto_local, r.motivo, r.pagado_en,
  r.cerrado_en, r.creado_en, CAST((julianday('now') - julianday(r.creado_en)) * 24 AS INTEGER) AS horas,
  r.monto_captura, r.revision`;

/**
 * C-CAJA-GERENTE (8 dic 2026, Richard: «solo vale lo que está en el sistema»). Lo que había que
 * transferir: los bolívares a la tasa del momento del pago o, sin tasa, el monto en dólares.
 */
export const esperadoDelPago = (f: { monto: number; pago_monto_local: number | null }) =>
  f.pago_monto_local == null ? Number(f.monto) : Number(f.pago_monto_local);
/** Lo que la captura dice que se transfirió cuadra con lo que había que transferir (medio por ciento o
 * un bolívar de diferencia por redondeo del banco). */
export function capturaCoincide(esperado: number, enCaptura: number | null) {
  if (enCaptura == null || enCaptura <= 0) return false;
  return Math.abs(enCaptura - esperado) <= Math.max(100, Math.round(esperado * 0.005));
}
/**
 * C-REFERENCIA-UNICA-RETIRO (23 dic 2026, Gerencia): la referencia de un pago, limpia para comparar:
 * sin espacios, puntos ni guiones, en mayúsculas y sin ceros delante («0012-3456» = «123456»).
 * `sqlReferenciaLimpia` hace lo mismo en la base, sobre una columna.
 */
export const referenciaLimpia = (ref: string) =>
  ref
    .toUpperCase()
    .replace(/[\s.-]/g, '')
    .replace(/^0+/, '');
const sqlReferenciaLimpia = (col: string) =>
  `ltrim(replace(replace(replace(upper(trim(${col})), ' ', ''), '.', ''), '-', ''), '0')`;
/** Marca de un retiro pagado con una referencia que ese Gerente ya usó: queda en revisión del equipo. */
export const REVISION_REFERENCIA_REPETIDA = 'referencia_repetida';

/** Cómo cuenta un retiro pagado en la caja del Gerente: válido, en revisión o rechazado por el equipo. */
export function estadoCaptura(f: {
  monto: number;
  pago_monto_local: number | null;
  monto_captura: number | null;
  revision: string | null;
}): 'coincide' | 'revisar' | 'no_coincide' {
  if (f.revision === 'ok') return 'coincide';
  if (f.revision === 'no_coincide') return 'no_coincide';
  // Pagado con una referencia que ya usó en otro retiro: no cuenta como válido hasta que el equipo lo mire.
  if (f.revision === REVISION_REFERENCIA_REPETIDA) return 'revisar';
  return capturaCoincide(
    esperadoDelPago(f),
    f.monto_captura == null ? null : Number(f.monto_captura),
  )
    ? 'coincide'
    : 'revisar';
}

const nombreBanco = (pais: string, banco: string) =>
  pais === 'VE' ? (bancoVenezuela(banco)?.nombre ?? banco) : banco;

/** Lo que cualquiera de las tres pantallas ve de un retiro (la captura, solo si la hay). */
const aRetiro = (f: FilaRetiro) => ({
  id: f.id,
  monto: Number(f.monto),
  moneda: f.moneda,
  pais: f.pais,
  banco: f.banco,
  bancoNombre: nombreBanco(f.pais, f.banco),
  cedula: f.cedula,
  telefono: f.telefono,
  estado: f.estado as 'pendiente' | 'pagado' | 'anulado',
  conCaptura: Boolean(f.captura),
  referencia: f.referencia,
  pagoTasa: f.pago_tasa == null ? null : Number(f.pago_tasa),
  pagoMontoLocal: f.pago_monto_local == null ? null : Number(f.pago_monto_local),
  motivo: f.motivo,
  pagadoEn: f.pagado_en,
  creadoEn: f.creado_en,
  horas: Number(f.horas ?? 0),
  atrasado: f.estado === 'pendiente' && Number(f.horas ?? 0) >= HORAS_RETIRO_PAGO_MOVIL,
  montoCaptura: f.monto_captura == null ? null : Number(f.monto_captura),
  estadoCaptura: f.estado === 'pagado' ? estadoCaptura(f) : null,
});
export type RetiroPagoMovil = ReturnType<typeof aRetiro>;

/** La tasa del día y lo que el monto vale en moneda local (solo si la billetera va en dólares). */
async function enLocal(db: D1Database, pais: string, moneda: string) {
  if (moneda !== 'USD') return null;
  const t = await tasaVigente(db, pais);
  return t ? { tasa: t.tasa, fecha: t.fecha } : null;
}
const local = (monto: number, tasa: { tasa: number } | null) =>
  tasa ? equivalenteLocal(monto, tasa.tasa) : null;

const devolucionDe = (cambios: CambioRetiro[] | undefined) =>
  cambios?.find((c) => c.accion === 'devuelto');

/** El Gerente de Zona (o agente activo) que atiende la zona; null si no hay. */
async function gerenteDeZona(db: D1Database, zonaId: string) {
  return db
    .prepare(
      `SELECT a.nombre FROM agentes a WHERE a.zona_id = ? AND a.estado = 'activo'
        ORDER BY (a.usuario_id IS NULL), a.creado_en LIMIT 1`,
    )
    .bind(zonaId)
    .first<{ nombre: string }>();
}

type Destino = { banco: string; cedula: string; telefono: string };
const mismoDestino = (a: Destino, b: Destino) =>
  soloCifras(a.cedula) === soloCifras(b.cedula) &&
  soloCifras(a.telefono) === soloCifras(b.telefono) &&
  // Sin código de banco (la cuenta lo guarda como texto libre) bastan la cédula y el celular.
  (!a.banco || !b.banco || a.banco === b.banco);

/** El banco de la cuenta de cobro es texto libre: aquí hace falta su código. Sin él, que lo elija. */
const codigoDeBanco = (pais: string, banco: string) =>
  pais !== 'VE'
    ? banco
    : ((
        bancoVenezuela(banco.trim()) ??
        BANCOS_VENEZUELA.find((b) => b.nombre.toLowerCase() === banco.trim().toLowerCase())
      )?.codigo ?? '');

/**
 * Lo que sale ya escrito al pedir (C-RETIRO-CORREGIR-DATOS). Gana lo MÁS RECIENTE entre su cuenta de
 * pago móvil activa y la última corrección de un retiro suyo; tras esa corrección, si pidió otro que no
 * se anuló, los datos de ese. Sin cuenta ni correcciones, su último retiro no anulado.
 * Si lo que toca proponer es igual a lo de un retiro que le devolvieron (y que nunca se le pagó después
 * con esos datos), no sale como `guardado` sino como `porRevisar`: la app lo escribe CON el aviso de
 * revisarlo, y una app vieja, que no sabe avisar, deja las casillas vacías.
 */
async function guardadoDe(
  db: D1Database,
  conductorId: string,
): Promise<{ guardado: Destino | null; porRevisar: Destino | null }> {
  const fila = await db
    .prepare(
      `SELECT pais, banco, identificador, datetime(creado_en) AS en FROM cuentas_cobro
        WHERE usuario_id = ? AND tipo = 'pago_movil' AND activa = 1 ORDER BY creado_en DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<{ pais: string; banco: string; identificador: string; en: string }>();
  // Se guarda como «0412-0000000 · V-00000000» (C-CUENTA-COBRO-VENEZUELA).
  const [telefono = '', cedula = ''] = (fila?.identificador ?? '').split('·').map((x) => x.trim());
  const cuenta = fila
    ? { banco: codigoDeBanco(fila.pais, fila.banco), cedula, telefono, en: fila.en }
    : null;
  const corregido = await db
    .prepare(
      `SELECT banco, cedula, telefono, datetime(creado_en) AS en FROM retiros_pago_movil_cambios
        WHERE conductor_id = ? AND accion = 'corregido' AND telefono <> ''
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<Destino & { en: string }>();
  const ultimo = await db
    .prepare(
      `SELECT banco, cedula, telefono, datetime(creado_en) AS en FROM retiros_pago_movil
        WHERE conductor_id = ? AND estado <> 'anulado' AND telefono <> ''
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<Destino & { en: string }>();
  const deRetiros = corregido && !(ultimo && ultimo.en > corregido.en) ? corregido : ultimo;
  const completa = cuenta?.telefono && cuenta.cedula ? cuenta : null;
  const elegido =
    completa && !(corregido && corregido.en >= completa.en) ? completa : (deRetiros ?? cuenta);
  if (!elegido) return { guardado: null, porRevisar: null };
  const datos = { banco: elegido.banco, cedula: elegido.cedula, telefono: elegido.telefono };
  const { results: devueltos } = await db
    .prepare(
      `SELECT c.banco, c.cedula, c.telefono FROM retiros_pago_movil_cambios c
        WHERE c.conductor_id = ? AND c.accion = 'devuelto'
          AND NOT EXISTS (SELECT 1 FROM retiros_pago_movil r
                WHERE r.conductor_id = c.conductor_id AND r.estado = 'pagado'
                  AND datetime(r.pagado_en) >= datetime(c.creado_en)
                  AND r.banco = c.banco AND r.cedula = c.cedula AND r.telefono = c.telefono)
        ORDER BY c.creado_en DESC LIMIT 20`,
    )
    .bind(conductorId)
    .all<Destino>();
  return devueltos.some((d) => mismoDestino(d, datos))
    ? { guardado: null, porRevisar: datos }
    : { guardado: datos, porRevisar: null };
}

/** Lo que ve el conductor en su billetera. */
export async function estadoRetiroPagoMovil(db: D1Database, conductorId: string) {
  const cuenta = await cuentaDeConductor(db, conductorId);
  const gerente = await gerenteDeZona(db, cuenta.zonaId);
  const sumas = await db
    .prepare(`SELECT ${SQL_GANANCIAS} AS ganancias`)
    .bind(conductorId)
    .first<{ ganancias: number }>();
  const ganancias = Math.max(0, Number(sumas?.ganancias ?? 0));
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS} FROM retiros_pago_movil r WHERE r.conductor_id = ? ORDER BY r.creado_en DESC LIMIT 10`,
    )
    .bind(conductorId)
    .all<FilaRetiro>();
  // C-RETIRO-CORREGIR-DATOS: el motivo solo le llega si se lo devolvió su Gerente (se escribió para él).
  // El de una anulación del equipo es una nota interna («lo verá el equipo»): no sale de aquí.
  const cambios = await cambiosDeRetiros(
    db,
    results.map((r) => r.id),
  );
  const lista = results.map((f) => {
    const devuelto = f.estado === 'anulado' ? devolucionDe(cambios.get(f.id)) : undefined;
    return { ...aRetiro(f), devuelto: Boolean(devuelto), motivo: devuelto?.motivo ?? '' };
  });
  const tasa = await enLocal(db, cuenta.pais, cuenta.moneda);
  return {
    disponible: retiraConGerente(cuenta.pais) && Boolean(gerente),
    conGerente: retiraConGerente(cuenta.pais),
    pais: cuenta.pais,
    moneda: cuenta.moneda,
    gerente: gerente?.nombre ?? null,
    ganancias,
    minimo: RETIRO_PAGO_MOVIL_MINIMO,
    maximo: Math.min(ganancias, RETIRO_PAGO_MOVIL_MAXIMO),
    horas: HORAS_RETIRO_PAGO_MOVIL,
    tasa,
    ...(await guardadoDe(db, conductorId)),
    pendiente: lista.find((r) => r.estado === 'pendiente') ?? null,
    historial: lista.filter((r) => r.estado !== 'pendiente'),
  };
}

/** El conductor pide su retiro: el monto queda apartado en la misma sentencia. */
export async function pedirRetiroPagoMovil(
  db: D1Database,
  conductorId: string,
  p: { monto: number; banco: string; cedula: string; telefono: string },
) {
  if (!Number.isSafeInteger(p.monto) || p.monto <= 0)
    throw new ErrorDatos('El monto no es válido.', 'monto', 400);
  const cuenta = await cuentaDeConductor(db, conductorId);
  if (!retiraConGerente(cuenta.pais))
    throw new ErrorDatos('En tu país el retiro va a tu banco con Stripe.', undefined, 409);
  // C-REVISOR-SIN-TRATO-ESPECIAL: sin Gerente en la zona nadie retira, tampoco la cuenta de revisión.
  if (!(await gerenteDeZona(db, cuenta.zonaId)))
    throw new ErrorDatos(
      'Tu zona todavía no tiene Gerente de Zona para pagar retiros.',
      undefined,
      409,
    );
  const datos = datosPagoMovil(cuenta.pais, p);
  if (p.monto < RETIRO_PAGO_MOVIL_MINIMO)
    throw new ErrorDatos('Puedes retirar desde 1 dólar.', 'monto', 422);
  if (p.monto > RETIRO_PAGO_MOVIL_MAXIMO)
    throw new ErrorDatos('Ese monto pasa lo más que se retira de una vez.', 'monto', 422);
  const id = nuevoId();
  const r = await db
    .prepare(
      // Solo nace si las ganancias alcanzan (y el índice único deja uno por pagar a la vez):
      // dos toques a la vez nunca apartan dos veces.
      `INSERT OR IGNORE INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
       SELECT ?2, ?1, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE ${SQL_GANANCIAS} >= ?6`,
    )
    .bind(
      conductorId,
      id,
      cuenta.zonaId,
      cuenta.pais,
      cuenta.moneda,
      p.monto,
      datos.banco,
      datos.cedula,
      datos.telefono,
    )
    .run();
  const despues = await estadoRetiroPagoMovil(db, conductorId);
  if (r.meta.changes) return despues.pendiente;
  if (despues.pendiente)
    throw new ErrorDatos(
      'Ya tienes un retiro esperando a tu Gerente de Zona. Cuando lo pague puedes pedir otro.',
      undefined,
      409,
    );
  throw new ErrorDatos('No tienes ganancias suficientes para ese monto.', 'monto', 409);
}

// ───────────────────────────── El Gerente de Zona ─────────────────────────────

/** «Retiros por pagar»: los de su zona por pagar (los más viejos primero) y lo pagado hace poco. */
export async function retirosDeLaZona(db: D1Database, a: Agente, extra = '[]') {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS}, u.nombre AS conductor, u.telefono AS conductor_telefono, g.nombre AS gerente
         FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
         LEFT JOIN agentes g ON g.id = r.agente_id
        WHERE r.zona_id = ?1 AND NOT ${sqlDeRevision('u', '?2')}
          AND (r.estado = 'pendiente' OR r.cerrado_en > datetime('now', '-30 days'))
        ORDER BY r.estado = 'pendiente' DESC, CASE WHEN r.estado = 'pendiente' THEN r.creado_en END ASC,
                 r.cerrado_en DESC
        LIMIT MAX(100,(SELECT COUNT(*) FROM retiros_pago_movil WHERE zona_id=?1 AND estado='pendiente'))`,
    )
    .bind(a.zona_id, extra)
    .all<
      FilaRetiro & { conductor: string; conductor_telefono: string | null; gerente: string | null }
    >();
  const zona = await db
    .prepare('SELECT pais, moneda FROM zonas WHERE id = ?')
    .bind(a.zona_id)
    .first<{ pais: string; moneda: string }>();
  const tasa = zona ? await enLocal(db, zona.pais, zona.moneda) : null;
  const cambios = await cambiosDeRetiros(
    db,
    results.map((r) => r.id),
  );
  return {
    horas: HORAS_RETIRO_PAGO_MOVIL,
    tasa,
    retiros: results.map((f) => ({
      ...aRetiro(f),
      conductor: f.conductor,
      conductorTelefono: f.conductor_telefono,
      gerente: f.gerente,
      // En bolívares, con la tasa de HOY (la que el Gerente usa al transferir).
      montoLocal: f.estado === 'pendiente' ? local(Number(f.monto), tasa) : null,
      cambios: cambios.get(f.id) ?? [],
    })),
  };
}

/** El retiro, si es de la zona del Gerente. 404 si no. */
export async function retiroDeZona(db: D1Database, a: Agente, id: string, extra = '[]') {
  const f = await db
    .prepare(
      `SELECT ${COLUMNAS} FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
        WHERE r.id = ?1 AND r.zona_id = ?2 AND NOT ${sqlDeRevision('u', '?3')}`,
    )
    .bind(id, a.zona_id, extra)
    .first<FilaRetiro>();
  if (!f) throw new ErrorDatos('Ese retiro no es de tu zona.', undefined, 404);
  return f;
}

/** Prefijo de las capturas de un retiro: una captura solo vale para SU retiro. */
export const prefijoCaptura = (id: string) => `retiro-pm/${id}/`;

/**
 * Marcar pagado: UNA sentencia que solo entra si el retiro sigue por pagar, es de su zona y la
 * captura es de ese retiro y existe. Repetir el toque (respuesta perdida) devuelve el mismo retiro
 * sin mover nada; otro Gerente que lo intente después recibe «ya se pagó».
 * C-REFERENCIA-UNICA-RETIRO: en esa misma sentencia, una referencia que el Gerente ya usó en otro retiro
 * pagado no lo marca pagado. Con `confirmarReferencia` («El número es correcto»: dos bancos pueden
 * repetir un número corto) sí se marca, pero queda en revisión del equipo y no cuenta como válido.
 * C-RETIRO-CORREGIR-DATOS: también exige que el banco, la cédula y el celular sigan siendo los que quien
 * paga tenía en pantalla (`vistos`). Si alguien los corrigió mientras tanto, no se marca pagado: el
 * dinero pudo salir a los datos de antes.
 */
export async function pagarRetiroPagoMovil(
  env: Env,
  db: D1Database,
  a: Agente,
  p: {
    id: string;
    captura: string;
    referencia: string;
    montoCaptura: number;
    confirmarReferencia?: boolean;
    vistos?: Destino;
  },
) {
  if (a.estado !== 'activo')
    throw new ErrorDatos('Tu cuenta está suspendida. Habla con Divoox.', undefined, 403);
  const clave = p.captura.replace(/^foto:/, '');
  if (!clave.startsWith(prefijoCaptura(p.id)))
    throw new ErrorDatos(
      'Primero adjunta la captura de la transferencia de este retiro.',
      'captura',
      422,
    );
  if (!env.BUCKET || !(await env.BUCKET.head(clave)))
    throw new ErrorDatos(
      'No encontramos la captura. Vuelve a subirla antes de marcarlo pagado.',
      'captura',
      422,
    );
  const { vistos } = p;
  // Un panel abierto desde antes de este candado no dice qué datos mostró: que se recargue.
  if (!vistos)
    throw new ErrorDatos(
      'Recarga esta página para ver los datos vigentes de este retiro. No se marcó como pagado.',
      undefined,
      409,
      'pagina_vieja',
    );
  const extra = correosRevisorExtra(env);
  const f = await retiroDeZona(db, a, p.id, extra);
  const tasa = await enLocal(db, f.pais, f.moneda);
  const enBs = local(Number(f.monto), tasa);
  // C-CAJA-SIN-NEGATIVO: en un país donde el Gerente paga de su fondo en bolívares, el retiro solo
  // se marca pagado si ese fondo lo cubre, en la MISMA sentencia (nada de pagos «de su bolsillo»).
  const conFondo = f.pais === 'VE' && enBs != null;
  // Tabuladores o saltos de línea pegados se guardan como espacios: la base los limpia igual.
  const referencia = p.referencia.replace(/\s+/g, ' ').trim().slice(0, 40);
  // C-REFERENCIA-OBLIGATORIA: en Venezuela todo pago móvil trae su número; sin él no se marca pagado.
  if (exigeReferenciaPagoMovil(f.pais) && !referenciaPagoMovilCompleta(referencia))
    throw new ErrorDatos(
      'Escribe el número de referencia del comprobante.',
      'referencia',
      422,
      'referencia_falta',
    );
  const limpia = referenciaLimpia(referencia);
  const repetida = `?11 <> '' AND EXISTS (SELECT 1 FROM retiros_pago_movil o
      WHERE o.agente_id = ?1 AND o.estado = 'pagado' AND o.id <> ?6
        AND ${sqlReferenciaLimpia('o.referencia')} = ?11)`;
  const r = await db
    .prepare(
      `UPDATE retiros_pago_movil SET estado = 'pagado', agente_id = ?1, captura = ?2, referencia = ?3,
              pago_tasa = ?4, pago_monto_local = ?5, monto_captura = ?8,
              revision = CASE WHEN ${repetida} THEN '${REVISION_REFERENCIA_REPETIDA}' ELSE revision END,
              pagado_en = ${ahoraSql}, cerrado_en = ${ahoraSql}
        WHERE id = ?6 AND zona_id = ?7 AND estado = 'pendiente'
          AND banco = ?13 AND cedula = ?14 AND telefono = ?15
          AND EXISTS (SELECT 1 FROM agentes g WHERE g.id = ?1 AND g.estado = 'activo')
          AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = retiros_pago_movil.conductor_id
                            AND ${sqlDeRevision('u', '?9')})
          AND (?10 = 0 OR ${sqlFondoBsDisponible('?1')} >= ?5)
          AND (?12 = 1 OR NOT (${repetida}))`,
    )
    .bind(
      a.id,
      clave,
      referencia,
      tasa?.tasa ?? null,
      enBs,
      p.id,
      a.zona_id,
      p.montoCaptura,
      extra,
      conFondo ? 1 : 0,
      limpia,
      p.confirmarReferencia ? 1 : 0,
      vistos.banco,
      vistos.cedula,
      vistos.telefono,
    )
    .run();
  const ahora = await retiroDeZona(db, a, p.id, extra);
  if (!r.meta.changes) {
    const cambiaron =
      ahora.banco !== vistos.banco ||
      ahora.cedula !== vistos.cedula ||
      ahora.telefono !== vistos.telefono;
    // El mismo Gerente repite el toque porque se le perdió la respuesta: el mismo retiro, sin mover nada.
    if (ahora.estado === 'pagado' && ahora.agente_id === a.id && !cambiaron) return aRetiro(ahora);
    if (ahora.estado === 'pagado')
      throw new ErrorDatos('Ese retiro ya se pagó. No transfieras otra vez.', undefined, 409);
    if (ahora.estado === 'pendiente' && cambiaron)
      throw new ErrorDatos(
        'Los datos de este retiro cambiaron mientras lo tenías abierto. No se marcó como pagado.',
        undefined,
        409,
        'datos_cambiaron',
      );
    if (ahora.estado === 'pendiente' && !p.confirmarReferencia && limpia) {
      const usada = await db
        .prepare(
          `SELECT 1 AS si FROM retiros_pago_movil o
            WHERE o.agente_id = ?1 AND o.estado = 'pagado' AND o.id <> ?2
              AND ${sqlReferenciaLimpia('o.referencia')} = ?3 LIMIT 1`,
        )
        .bind(a.id, p.id, limpia)
        .first<{ si: number }>();
      if (usada)
        throw new ErrorDatos(
          'Esa referencia ya la usaste en otro retiro. Revisa el número en el comprobante de este pago.',
          'referencia',
          409,
          'referencia_repetida',
        );
    }
    if (ahora.estado === 'pendiente' && conFondo && enBs != null) {
      const fondo = await fondoBsDelGerente(db, a.id);
      const falta = enBs - fondo.disponible;
      await avisarFaltaFondo(env, db, a.id, `falta:${p.id}`, {
        es: `No alcanza el fondo para pagar el retiro de ${bsTexto(enBs)}: te quedan ${bsTexto(fondo.disponible)}. Faltan ${bsTexto(falta)}. Divoox ya está avisado.`,
        en: `Your float doesn’t cover the ${bsTexto(enBs)} withdrawal: you have ${bsTexto(fondo.disponible)} left. ${bsTexto(falta)} short. Divoox has been notified.`,
      }).catch((e: unknown) => console.error('retiro pago móvil: aviso de falta de fondo', e));
      // C-FONDO-PROPIO-GERENTE: donde el fondo lo pone él, nadie tiene que «recargarle».
      if (fondo.propio)
        throw new ErrorDatos(
          'Tu fondo propio anotado no alcanza para este retiro. Todavía no transfieras: dile a Divoox cuánto agregas de tu cuenta para que lo anote.',
          'fondo',
          409,
        );
      throw new ErrorDatos(
        'Tu fondo para pagar no alcanza para este retiro. No transfieras de tu bolsillo: el retiro espera y Divoox ya sabe que debe recargarte.',
        'fondo',
        409,
      );
    }
    throw new ErrorDatos(
      'Ese retiro se anuló y el dinero volvió al conductor. No transfieras.',
      undefined,
      409,
    );
  }
  const usd = (Number(ahora.monto) / 100).toFixed(2);
  await notificar(env, db, { id: ahora.conductor_id, app: 'repartidor' }, (i) =>
    i === 'es'
      ? {
          titulo: 'Tu retiro fue pagado',
          cuerpo: `${a.nombre} te transfirió $${usd} a tu pago móvil. Abre tu billetera para ver la captura.`,
          canal: 'dinero',
        }
      : {
          titulo: 'Your withdrawal was paid',
          cuerpo: `${a.nombre} sent $${usd} to your mobile payment account. Open your wallet to see the receipt.`,
          canal: 'dinero',
        },
  ).catch((e: unknown) => console.error('retiro pago móvil: aviso al conductor', e));
  return aRetiro(ahora);
}

// ───────────────────────────── El equipo (superadmin) ─────────────────────────────

/**
 * C-PENDIENTE-UNA-FUENTE: un retiro atrasado (alias `r`, su conductor `u`): por pagar desde hace
 * `HORAS_RETIRO_PAGO_MOVIL` horas o más y no de una cuenta de revisión. La MISMA regla que pone en rojo
 * la lista del equipo (`atrasado`) y que cuenta el número del menú «Retiros por pago móvil».
 */
export const sqlRetiroAtrasado = (extra: string) => `r.estado = 'pendiente'
  AND r.creado_en <= datetime('now', '-${HORAS_RETIRO_PAGO_MOVIL} hours')
  AND NOT ${sqlDeRevision('u', extra)}`;

/** Todos los retiros, con su estado; los que pasan de 72 horas sin pagar salen marcados. */
export async function retirosParaElEquipo(db: D1Database, estado?: string, extra = '[]') {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS}, u.nombre AS conductor, z.nombre AS zona, g.nombre AS gerente,
              ${sqlDeRevision('u', '?1')} AS de_revision
         FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
         LEFT JOIN zonas z ON z.id = r.zona_id LEFT JOIN agentes g ON g.id = r.agente_id
        ${estado ? 'WHERE r.estado = ?2' : ''}
        ORDER BY r.estado = 'pendiente' DESC, r.creado_en DESC LIMIT 300`,
    )
    .bind(extra, ...(estado ? [estado] : []))
    .all<
      FilaRetiro & {
        conductor: string;
        zona: string | null;
        gerente: string | null;
        de_revision: number;
      }
    >();
  const cambios = await cambiosDeRetiros(
    db,
    results.map((r) => r.id),
  );
  const lista = results.map((f) => ({
    ...aRetiro(f),
    cambios: cambios.get(f.id) ?? [],
    // Apartado: ningún Gerente lo ve ni lo paga, así que nunca se pone en rojo.
    ...(Number(f.de_revision) === 1 ? { atrasado: false } : {}),
    deRevision: Number(f.de_revision) === 1,
    conductor: f.conductor,
    zona: f.zona ?? f.zona_id,
    gerente: f.gerente,
  }));
  return {
    horas: HORAS_RETIRO_PAGO_MOVIL,
    retiros: lista,
    porPagar: lista.filter((r) => r.estado === 'pendiente').length,
    atrasados: lista.filter((r) => r.atrasado).length,
  };
}

/**
 * El equipo anula un retiro por pagar (datos equivocados): el monto vuelve, una sola vez.
 * C-RETIRO-CORREGIR-DATOS: el Gerente lo devuelve por aquí mismo, solo en su zona, con su registro
 * (`antes`) en la misma tanda.
 */
export async function anularRetiroPagoMovil(
  db: D1Database,
  id: string,
  motivo: string,
  deZona?: { zonaId: string; antes: D1PreparedStatement },
) {
  const anular = db
    .prepare(
      `UPDATE retiros_pago_movil SET estado = 'anulado', motivo = ?1, cerrado_en = ${ahoraSql}
        WHERE id = ?2 AND estado = 'pendiente' AND (?3 IS NULL OR zona_id = ?3)`,
    )
    .bind(motivo.trim().slice(0, 200), id, deZona?.zonaId ?? null);
  const r = (await db.batch(deZona ? [deZona.antes, anular] : [anular])).at(-1);
  if (!r?.meta.changes) throw new ErrorDatos('Ese retiro ya no está por pagar.', undefined, 409);
}

/** La clave de la captura de un retiro (para servirla). null si no tiene. */
export async function capturaDe(
  db: D1Database,
  id: string,
  filtro: { conductorId?: string; zonaId?: string } = {},
) {
  const f = await db
    .prepare(
      `SELECT captura FROM retiros_pago_movil WHERE id = ?1
          AND (?2 IS NULL OR conductor_id = ?2) AND (?3 IS NULL OR zona_id = ?3)`,
    )
    .bind(id, filtro.conductorId ?? null, filtro.zonaId ?? null)
    .first<{ captura: string | null }>();
  return f?.captura ?? null;
}

/**
 * C-CAJA-GERENTE: el equipo mira la captura de un retiro pagado que no cuadra y decide: «ok» (la
 * captura sí corresponde: cuenta como pagado en la caja del Gerente) o «no_coincide» (no cuenta: el
 * Gerente sigue debiendo ese dinero). Solo sobre retiros pagados; lo pagado en sí no cambia.
 */
export async function revisarCapturaRetiro(
  db: D1Database,
  id: string,
  resultado: 'ok' | 'no_coincide',
  autorId: string,
) {
  const r = await db
    .prepare(
      `UPDATE retiros_pago_movil SET revision = ?, revisado_por = ?, revisado_en = ${ahoraSql}
        WHERE id = ? AND estado = 'pagado'`,
    )
    .bind(resultado, autorId, id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Solo se revisa la captura de un retiro ya pagado.', undefined, 409);
}
