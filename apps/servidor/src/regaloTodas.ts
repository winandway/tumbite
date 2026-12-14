import type { PasoRegalo, RegaloCuenta } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { barraActivacion } from './activacion';
import { avisarSaldoRecargado } from './avisoSaldo';
import { huellaTelefono } from './regalosDivoox';
import { asegurarLotes, sentenciasPasarBonoCliente } from './saldoLotes';
import { sentenciaMovimientoDeLote } from './saldoRegalos';
import { cuentaDeConductor, cobroComoCliente } from './saldoConductores';
import { regaloVigenteConductor } from './regaloConductorVence';
import { SQL_ANTES_DEL_FIN, bonoCerradoPara, tipoBonoDeRol } from './finBono';
import { entregarPromo, promoPendiente } from './promoCarreras';
import { avisoVenceDeCuenta } from './promoVenceZona';

/**
 * C-REGALO-TODAS (1 dic 2026, decisión de Richard): «todas las cuentas deben de tener $5. Todas,
 * absolutamente todas las cuentas. La del cliente y la cuenta directamente de los conductores.
 * Independientemente si está activa o no… le debe salir una tarjeta regalo». Todos los países.
 *
 * - Toda cuenta REAL de cliente y de conductor recibe 5 USD una sola vez en la vida, sin importar si
 *   está verificada, activa o cuándo se registró. Quedan fuera las de prueba,
 *   las nuestras (Soporte, @windoce.com, @divoox.com) y las borradas.
 * - El conductor, en su saldo prepago (`regalo_nuevo`, el mismo índice único de una vez en la vida).
 *   El cliente, en su Saldo Divoox (un lote de regalo de bienvenida). La protección antifraude de hoy
 *   sigue: el cliente lo recibe con su celular CONFIRMADO, uno por número de celular.
 * - Nace APAGADO (`config.regalo_todas_las_cuentas`): darle dinero a cuentas reales lo enciende Richard.
 *   Encendido, se entrega al abrir la app (GET /cuentas/yo/regalo) y de una vez con
 *   POST /admin/regalo-todas/entregar. Sale de un presupuesto propio (el de la configuración).
 */
export const CLAVE_REGALO_TODAS = 'regalo_todas_las_cuentas';
export const REGLA_TODAS = 'regalo-todas';
const MOTIVO_CONDUCTOR = 'Regalo de bienvenida de Divoox (para todas las cuentas)';
const VIGENCIA_DIAS = 30;

export type ConfigRegaloTodas = { activo: boolean; monto: number; presupuesto: number };
export const REGALO_TODAS_DE_FABRICA: ConfigRegaloTodas = {
  activo: false,
  monto: 500,
  presupuesto: 0,
};

export async function leerRegaloTodas(db: D1Database): Promise<ConfigRegaloTodas> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_REGALO_TODAS)
    .first<{ valor: string }>();
  try {
    const o = JSON.parse(f?.valor ?? '{}') as Partial<ConfigRegaloTodas>;
    return {
      activo: o.activo === true,
      monto: Math.max(1, Math.min(1000, Math.floor(Number(o.monto ?? 500)) || 500)),
      presupuesto: Math.max(0, Math.floor(Number(o.presupuesto ?? 0)) || 0),
    };
  } catch {
    return REGALO_TODAS_DE_FABRICA;
  }
}

export async function guardarRegaloTodas(
  db: D1Database,
  autorId: string,
  c: ConfigRegaloTodas,
): Promise<void> {
  const antes = await leerRegaloTodas(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(CLAVE_REGALO_TODAS, JSON.stringify(c)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'regalo_todas', 'config:${CLAVE_REGALO_TODAS}', ?, ?)`,
      )
      .bind(autorId, JSON.stringify(antes), JSON.stringify(c)),
  ]);
}

/**
 * SQL: a la cuenta `u` le toca el regalo y las promociones (ni de prueba, ni nuestra, ni borrada).
 * C-REVISOR-SIN-TRATO-ESPECIAL (11 dic 2026): la cuenta de revisión de las tiendas NO queda fuera por
 * serlo: recibe y ve lo mismo que cualquier cuenta con sus mismos datos.
 */
export const CUENTA_RECIBE_REGALO_SQL = `COALESCE(u.es_prueba, 0) = 0
  AND u.nombre NOT LIKE '%Soporte%'
  AND lower(substr(u.correo, instr(u.correo, '@') + 1)) NOT IN ('windoce.com', 'divoox.com')
  AND u.nombre <> 'Cuenta borrada'
  AND u.clave_hash <> 'borrada'`;

/**
 * SQL: la cuenta `u` es de una persona real. SOLO para contar (tableros y métricas): además saca las
 * cuentas de revisión de las tiendas, que no son clientes. Nunca decide lo que una cuenta ve o recibe.
 */
export const CUENTA_REAL_SQL = `${CUENTA_RECIBE_REGALO_SQL}
  AND lower(u.correo) NOT IN (SELECT lower(r.correo) FROM revisores r)`;

/** Lo ya regalado por esta regla (conductores y clientes reales), para el presupuesto. */
export const SQL_GASTADO = `(SELECT COALESCE(SUM(c.monto), 0) FROM cargas_saldo_conductor c
    WHERE c.tipo = 'regalo_nuevo' AND c.motivo = '${MOTIVO_CONDUCTOR}')
  + (SELECT COALESCE(SUM(l.monto_inicial), 0) FROM saldo_cliente_lotes l WHERE l.regla_id = '${REGLA_TODAS}')`;

type Cuenta = {
  id: string;
  rol: string;
  real: number;
  activo: number;
  telefono: string | null;
  telefono_canonico: string | null;
  verificado: string | null;
  zona_id: string | null;
  nombre: string;
  creado_en: string | null;
};

async function leerCuenta(db: D1Database, id: string): Promise<Cuenta | null> {
  return db
    .prepare(
      `SELECT u.id, u.rol, (${CUENTA_RECIBE_REGALO_SQL}) AS real, u.activo, u.telefono, u.telefono_canonico,
              u.telefono_verificado_en AS verificado, COALESCE(r.zona_id, u.zona_id) AS zona_id, u.nombre, u.creado_en
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(id)
    .first<Cuenta>();
}

/** El regalo que ya tiene (el de su ciudad o el de esta regla), o null. */
async function yaRecibido(db: D1Database, c: Cuenta) {
  if (c.rol === 'repartidor')
    return db
      .prepare(
        "SELECT monto, moneda, vence_en FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
      )
      .bind(c.id)
      .first<{ monto: number; moneda: string; vence_en: string | null }>();
  return db
    .prepare(
      "SELECT monto_inicial AS monto, moneda, vence_en FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida' ORDER BY creado_en LIMIT 1",
    )
    .bind(c.id)
    .first<{ monto: number; moneda: string; vence_en: string | null }>();
}

/**
 * Entrega el regalo a ESTA cuenta si le toca (regla encendida, cuenta real, sin regalo todavía, dentro
 * del presupuesto). Devuelve el monto entregado o 0. Nunca lanza: un fallo deja el regalo para la
 * próxima vez.
 */
export async function entregarRegaloTodas(
  env: Env | undefined,
  db: D1Database,
  id: string,
): Promise<number> {
  try {
    const cfg = await leerRegaloTodas(db);
    if (!cfg.activo) return 0;
    const c = await leerCuenta(db, id);
    if (!c || Number(c.real) !== 1 || (c.rol !== 'repartidor' && c.rol !== 'cliente')) return 0;
    if (await yaRecibido(db, c)) return 0;
    // C-FIN-BONO-12DIC: cuenta creada desde el 12 dic 2026 (00:00 de Venezuela), o plazo vencido.
    if (await bonoCerradoPara(db, tipoBonoDeRol(c.rol) ?? 'clientes', c.creado_en)) return 0;
    return c.rol === 'repartidor'
      ? await alConductor(env, db, c, cfg)
      : await alCliente(db, c, cfg);
  } catch (e) {
    console.error('regalo para todas: no se pudo entregar', id, String(e));
    return 0;
  }
}

async function alConductor(
  env: Env | undefined,
  db: D1Database,
  c: Cuenta,
  cfg: ConfigRegaloTodas,
): Promise<number> {
  const cuenta = await cuentaDeConductor(db, c.id);
  // El regalo es en dólares: solo va al saldo en dólares (Venezuela y Estados Unidos). Un saldo en otra
  // moneda (Perú, en soles) no se mezcla con dólares: esa cuenta no lo recibe por esta regla.
  if (cuenta.moneda !== 'USD') return 0;
  const id = nuevoId();
  const [ins] = await db.batch([
    // Una vez en la vida (índice único de regalo_nuevo) y dentro del presupuesto, en la MISMA sentencia.
    db
      .prepare(
        `INSERT OR IGNORE INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, vence_en)
         SELECT ?1, ?2, ?3, ?4, 'USD', ?5, 'regalo_nuevo', '${MOTIVO_CONDUCTOR}', datetime('now', '+${VIGENCIA_DIAS} days')
          WHERE ${SQL_GASTADO} + ?5 <= ?6 AND NOT ${cobroComoCliente('?2')}`,
      )
      .bind(id, c.id, cuenta.zonaId, cuenta.pais, cfg.monto, cfg.presupuesto),
    db
      .prepare(
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
         SELECT ?, ?, 'prepago', ?, 'USD', ?, 'carga_regalo_nuevo', ? WHERE EXISTS (SELECT 1 FROM cargas_saldo_conductor WHERE id = ?)`,
      )
      .bind(crypto.randomUUID(), c.id, cuenta.pais, cfg.monto, `carga-saldo:${id}`, id),
    // C-BONO-PASA-A-CONDUCTOR: su regalo de cliente intacto se cierra en el mismo lote.
    ...sentenciasPasarBonoCliente(db, c.id, id),
  ]);
  if (!ins?.meta.changes) return 0;
  await avisarSaldoRecargado(env, db, c.id, cfg.monto, 'USD', true).catch(() => undefined);
  return cfg.monto;
}

async function alCliente(db: D1Database, c: Cuenta, cfg: ConfigRegaloTodas): Promise<number> {
  // La protección de hoy: celular confirmado por código y un regalo por número.
  if (!c.verificado) return 0;
  const tel = await huellaTelefono(c.telefono_canonico ?? c.telefono);
  if (!tel) return 0;
  await asegurarLotes(db, c.id);
  const loteId = nuevoId();
  const [ins] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_bienvenidas (cliente_id, telefono, aparato, regla_id, lote_id, monto)
         SELECT ?1, ?2, ?3, '${REGLA_TODAS}', ?4, ?5
          WHERE NOT EXISTS (SELECT 1 FROM saldo_bienvenidas b WHERE b.cliente_id = ?1 OR b.telefono = ?2)
            AND ${SQL_GASTADO} + ?5 <= ?6`,
      )
      .bind(c.id, tel, `sin-aparato:${c.id}`, loteId, cfg.monto, cfg.presupuesto),
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, vence_en, movimiento_ref)
         SELECT ?1, ?2, 'USD', 'regalo', 'bienvenida', '${REGLA_TODAS}', ?3, ?4, ?4, datetime('now', '+${VIGENCIA_DIAS} days'), ?5
          WHERE EXISTS (SELECT 1 FROM saldo_bienvenidas b WHERE b.cliente_id = ?2 AND b.lote_id = ?1)`,
      )
      .bind(loteId, c.id, c.zona_id, cfg.monto, `bienvenida:${c.id}`),
    sentenciaMovimientoDeLote(db, loteId, 'Regalo de bienvenida'),
  ]);
  return ins?.meta.changes ? cfg.monto : 0;
}

/** Los pasos del conductor que no cuentan para usar el regalo (el saldo lo da el regalo mismo). */
const NO_CUENTAN = new Set(['saldo', 'conectado', 'pago_movil', 'papeles_pais']);

/**
 * C-TARJETA-VIRTUAL: el saldo de REGALO que le queda, sumado (cada regalo futuro entra aquí): el
 * cliente, sus lotes de regalo vigentes; el conductor, su regalo de arranque vigente; el comercio, su
 * regalo de bienvenida vigente.
 */
async function regaloAcumulado(db: D1Database, c: Cuenta): Promise<number> {
  if (c.rol === 'repartidor') return (await regaloVigenteConductor(db, c.id))?.monto ?? 0;
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(restante), 0) AS s FROM saldo_cliente_lotes
        WHERE cliente_id = ? AND tipo = 'regalo' AND (vence_en IS NULL OR vence_en > datetime('now'))`,
    )
    .bind(c.id)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

/**
 * C-REGALO-COMERCIO-TARJETA-UNA-VEZ y C-REGALO-TARJETA-UNA-VEZ (14 dic 2026, Richard por Gerencia):
 * los regalos dados antes de esta fecha ya se vieron (la tarjeta estuvo fija en el inicio); no vuelven
 * a salir en grande.
 */
export const CORTE_TARJETA_REGALO_COMERCIO = '2026-12-14 00:00:00';

/** ¿La tarjeta grande ya salió para el regalo dado en `ultimo`? */
function tarjetaYaVista(ultimo: string | null, vistoEn: string | null): boolean {
  const u = ultimo ?? '';
  return u < CORTE_TARJETA_REGALO_COMERCIO || (vistoEn !== null && vistoEn >= u);
}

/** El regalo de bienvenida de los negocios de esta cuenta (C-REGALO-COMERCIO-NUEVO), si está vigente. */
async function regaloDeComercio(db: D1Database, c: Cuenta): Promise<RegaloCuenta | null> {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(g.monto), 0) AS monto, MAX(g.moneda) AS moneda, MIN(g.vence_en) AS vence_en,
              MAX(r.nombre) AS nombre, MAX(g.creado_en) AS ultimo,
              (SELECT visto_en FROM regalo_tarjeta_vista WHERE usuario_id = ?1) AS visto_en
         FROM regalos_comercio_dados g JOIN restaurantes r ON r.id = g.restaurante_id
        WHERE r.dueno_id = ?1 AND g.vencido = 0`,
    )
    .bind(c.id)
    .first<{
      monto: number;
      moneda: string | null;
      vence_en: string | null;
      nombre: string | null;
      ultimo: string | null;
      visto_en: string | null;
    }>();
  if (!f || Number(f.monto) <= 0) return null;
  const vista = tarjetaYaVista(f.ultimo, f.visto_en);
  return {
    monto: Number(f.monto),
    moneda: f.moneda ?? 'USD',
    estado: 'listo',
    falta: [],
    // C-REGALO-COMERCIO-NO-VENCE: el regalo del negocio no vence; nunca se le dice «tu saldo vence».
    venceEn: null,
    nombre: f.nombre ?? c.nombre,
    vista,
  };
}

/** C-REGALO-COMERCIO-TARJETA-UNA-VEZ: la tarjeta grande ya salió; desde ahora, solo la línea. */
export async function marcarTarjetaRegaloVista(db: D1Database, usuarioId: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO regalo_tarjeta_vista (usuario_id, visto_en) VALUES (?, datetime('now'))
       ON CONFLICT (usuario_id) DO UPDATE SET visto_en = excluded.visto_en`,
    )
    .bind(usuarioId)
    .run();
}

/**
 * La tarjeta regalo de la cuenta (Inicio y Cuenta de las tres apps), o null si no hay nada que
 * mostrar: sin regalo y con la regla apagada (nunca se promete lo que no se va a dar), o con el regalo
 * ya gastado.
 */
export async function regaloDeCuenta(
  env: Env | undefined,
  db: D1Database,
  id: string,
  idioma: 'es' | 'en' = 'es',
): Promise<RegaloCuenta | null> {
  const r0 = await regaloDeCuentaSinAviso(env, db, id, idioma);
  if (!r0 || r0.estado === 'por_recibir') return r0;
  // C-REGALO-TARJETA-UNA-VEZ (14 dic 2026, Richard por Gerencia, tras verla fija en la Cuenta de
  // Driver): la tarjeta grande del conductor sale una vez; después es una línea en su saldo.
  const r = r0.vista === undefined ? { ...r0, vista: await vistaConductor(db, id) } : r0;
  // C-PROMO-VENCE-ZONA: si su saldo de promoción vence por una regla de su zona, la tarjeta lo dice.
  const rol = await db
    .prepare('SELECT rol FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ rol: string }>();
  if (rol?.rol !== 'cliente' && rol?.rol !== 'repartidor') return r;
  const a = await avisoVenceDeCuenta(db, { id, rol: rol.rol }, idioma);
  return a ? { ...r, venceEn: a.venceEn, aviso: { texto: a.texto, cuenta: a.cuenta } } : r;
}

/** undefined para quien no es conductor (el cliente sigue con su tarjeta de siempre). */
async function vistaConductor(db: D1Database, id: string): Promise<boolean | undefined> {
  const f = await db
    .prepare(
      `SELECT (SELECT MAX(creado_en) FROM cargas_saldo_conductor
                WHERE conductor_id = ?1 AND tipo = 'regalo_nuevo') AS ultimo,
              (SELECT visto_en FROM regalo_tarjeta_vista WHERE usuario_id = ?1) AS visto_en,
              (SELECT rol FROM usuarios WHERE id = ?1) AS rol`,
    )
    .bind(id)
    .first<{ ultimo: string | null; visto_en: string | null; rol: string | null }>();
  if (f?.rol !== 'repartidor' || !f.ultimo) return undefined;
  return tarjetaYaVista(f.ultimo, f.visto_en);
}

async function regaloDeCuentaSinAviso(
  env: Env | undefined,
  db: D1Database,
  id: string,
  idioma: 'es' | 'en',
): Promise<RegaloCuenta | null> {
  const c = await leerCuenta(db, id);
  if (!c) return null;
  if (c.rol === 'restaurante') return regaloDeComercio(db, c);
  if (c.rol !== 'repartidor' && c.rol !== 'cliente') return null;
  const cfg = await leerRegaloTodas(db);
  if (cfg.activo) await entregarRegaloTodas(env, db, id);
  if (c.rol === 'cliente') await entregarPromo(env, db, id);
  const ya = await yaRecibido(db, c);
  // C-PROMO-CARRERAS: sin saldo de regalo, la tarjeta del cliente dice cuánto le falta para ganarla.
  const promo = async (): Promise<RegaloCuenta | null> => {
    if (c.rol !== 'cliente') return null;
    const acumulado = await regaloAcumulado(db, c);
    if (acumulado > 0)
      return { monto: acumulado, moneda: 'USD', estado: 'listo', falta: [], nombre: c.nombre };
    const p = await promoPendiente(db, id, idioma);
    return p
      ? {
          monto: p.monto,
          moneda: 'USD',
          estado: 'por_recibir',
          // Frases ya en su idioma: las apps publicadas muestran tal cual lo que no conocen.
          falta: p.falta as PasoRegalo[],
          nombre: c.nombre,
        }
      : null;
  };
  if (!ya) {
    if (!cfg.activo || Number(c.real) !== 1) return promo();
    // C-FIN-BONO-12DIC: tras el corte (o con el plazo vencido) no se promete un regalo que no llega.
    if (await bonoCerradoPara(db, tipoBonoDeRol(c.rol) ?? 'clientes', c.creado_en)) return promo();
    const falta: PasoRegalo[] = c.rol === 'cliente' && !c.verificado ? ['confirmar_celular'] : [];
    // Le toca y todavía no le llegó por otra razón (presupuesto): no se muestra una promesa vacía.
    if (!falta.length) return promo();
    return { monto: cfg.monto, moneda: 'USD', estado: 'por_recibir', falta, nombre: c.nombre };
  }
  const acumulado = await regaloAcumulado(db, c);
  if (acumulado <= 0) return promo();
  const base = {
    monto: acumulado,
    moneda: ya.moneda || 'USD',
    venceEn: ya.vence_en,
    nombre: c.nombre,
  };
  if (c.rol === 'cliente') return { ...base, estado: 'listo', falta: [] };
  const barra = await barraActivacion(db, id, env);
  if (barra.listo || barra.listoSinSaldo) return { ...base, estado: 'listo', falta: [] };
  const falta = barra.pasos
    .filter((p) => p.estado !== 'hecho' && !p.opcional && !NO_CUENTAN.has(p.clave))
    .map((p) => p.clave as PasoRegalo);
  return { ...base, estado: falta.length ? 'por_usar' : 'listo', falta };
}

/**
 * Las cuentas reales que todavía no lo tienen (para entregar de una vez con el sí de Richard).
 * `soloEntregables`: sin los clientes que todavía no confirmaron su celular (no pueden recibirlo).
 */
export async function cuentasSinRegalo(
  db: D1Database,
  limite = 500,
  soloEntregables = false,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id FROM usuarios u
        WHERE u.rol IN ('cliente', 'repartidor') AND ${CUENTA_RECIBE_REGALO_SQL}
          AND ${SQL_ANTES_DEL_FIN('u.rol', 'u.creado_en')}
          AND NOT EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo')
          AND NOT (CASE WHEN u.rol = 'repartidor' THEN ${cobroComoCliente('u.id')}
                        ELSE EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida') END)
          ${soloEntregables ? "AND (u.rol = 'repartidor' OR u.telefono_verificado_en IS NOT NULL)" : ''}
        ORDER BY u.creado_en LIMIT ?`,
    )
    .bind(limite)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

/**
 * La vuelta del reloj (cada minuto): con la regla encendida, entrega a las cuentas que faltan, de a 25.
 * Apagada, una sola lectura. Así, al encenderla, todas reciben sin que nadie tenga que entrar al panel.
 */
export async function regalosTodasAtrasados(env: Env | undefined, db: D1Database, limite = 25) {
  const cfg = await leerRegaloTodas(db);
  if (!cfg.activo) return { cuentas: 0, total: 0 };
  let cuentas = 0;
  let total = 0;
  for (const id of await cuentasSinRegalo(db, limite, true)) {
    const m = await entregarRegaloTodas(env, db, id);
    if (m > 0) {
      cuentas++;
      total += m;
    }
  }
  return { cuentas, total };
}
