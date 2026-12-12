import type { BonoBienvenida } from '@tumbite/compartido';
import { CUENTA_REAL_SQL, SQL_GASTADO, leerRegaloTodas } from './regaloTodas';
import { huellaTelefono } from './regalosDivoox';
import { corteBono, motivoFinBono } from './finBono';
import { ORIGEN_SQL, type OrigenCampana } from './rutas/campana';

/**
 * C-CLIENTES-PANEL (1 dic 2026, orden de Richard por Gerencia, con la campaña de Meta corriendo) —
 * todos los países. Arriba de «Clientes», la actividad de un vistazo: cuántos clientes nuevos hubo hoy,
 * ayer, esta semana, este mes y el mes pasado, por ciudad; y debajo la lista de los nuevos con su
 * ciudad, su origen, si confirmó el celular, sus 5 USD de bienvenida (fecha o motivo), si está activo
 * y su primer pedido. Solo lee; las cuentas de prueba nunca cuentan.
 *
 * Los días son los de quien mira (`tz`, los minutos de `getTimezoneOffset()` del navegador): «hoy»
 * para Richard es su día, no el de Greenwich.
 */

export type ContadoresClientes = {
  hoy: number;
  ayer: number;
  semana: number;
  mes: number;
  mesPasado: number;
};

export type ClienteNuevo = {
  id: string;
  nombre: string;
  alta: string;
  zonaId: string | null;
  ciudad: string | null;
  /** C-CLIENTES-CIUDAD-REAL: su ciudad real no tiene servicio todavía (está en la lista de espera). */
  sinServicio: boolean;
  origen: OrigenCampana;
  celularVerificado: boolean;
  activo: boolean;
  primerPedido: string | null;
  bono: BonoBienvenida;
};

export type ClientesNuevos = {
  /** Días locales de cada período (AAAA-MM-DD), para que la pantalla los diga. */
  periodos: { hoy: string; ayer: string; semana: string; mes: string; mesPasado: string };
  total: ContadoresClientes;
  porCiudad: ({
    zonaId: string | null;
    ciudad: string | null;
    sinServicio: boolean;
  } & ContadoresClientes)[];
  lista: ClienteNuevo[];
  /** C-CLIENTES-CIUDAD-REAL: clientes de los últimos 7 días sin NINGÚN dato de ciudad (alarma). */
  sinCiudad7d: number;
  /**
   * C-BONO-FALTA-CELULAR: clientes de los últimos 30 días que todavía no confirmaron su celular (y por
   * eso no recibieron su bono). El tablero lo dice y lleva a esa lista.
   */
  sinCelular30d: number;
};

/** C-BONO-FALTA-CELULAR: sin el celular confirmado y sin su regalo de bienvenida todavía. */
const SIN_CELULAR_SQL = `u.telefono_verificado_en IS NULL
  AND NOT EXISTS (SELECT 1 FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida')`;

/**
 * C-CLIENTES-CIUDAD-REAL (2 dic 2026, Richard: «los clientes es la vida»). La ciudad de cada cliente
 * en el tablero: la zona con servicio, o la ciudad real que dio al registrarse aunque todavía no tenga
 * servicio («Caja Seca · sin servicio»). Solo es «sin ciudad» quien no dio ningún dato.
 */
const CLAVE_CIUDAD_SQL = `CASE WHEN u.zona_id IS NOT NULL THEN u.zona_id
  WHEN u.lugar_ciudad IS NOT NULL THEN 'lugar:' || COALESCE(u.lugar_id, u.lugar_ciudad) END`;
const NOMBRE_CIUDAD_SQL = 'COALESCE(z.nombre, u.lugar_ciudad)';
const SIN_SERVICIO_SQL =
  'CASE WHEN u.zona_id IS NULL AND u.lugar_ciudad IS NOT NULL THEN 1 ELSE 0 END';

const dia = (d: Date) => d.toISOString().slice(0, 10);

/** Los cortes de cada período en días locales, a partir de «ahora» y del desfase del navegador. */
export function periodosClientes(ahora: Date, tz: number) {
  const local = new Date(ahora.getTime() - tz * 60_000);
  const hoy = dia(local);
  const ayer = dia(new Date(local.getTime() - 86_400_000));
  // La semana empieza el lunes, como en el calendario de Venezuela y de Estados Unidos laboral.
  const desdeLunes = (local.getUTCDay() + 6) % 7;
  const semana = dia(new Date(local.getTime() - desdeLunes * 86_400_000));
  const mes = `${hoy.slice(0, 8)}01`;
  const pasado = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1));
  const mesPasado = dia(pasado);
  return { hoy, ayer, semana, mes, mesPasado };
}

const vacios = (): ContadoresClientes => ({ hoy: 0, ayer: 0, semana: 0, mes: 0, mesPasado: 0 });

export async function leerClientesNuevos(
  db: D1Database,
  o: {
    ahora: Date;
    tz: number;
    zona: string | null;
    limite: number;
    alcance: { sql: string; valores: unknown[] };
    /** C-BONO-FALTA-CELULAR: la lista solo con quienes todavía no confirmaron su celular. */
    sinCelular?: boolean;
  },
): Promise<ClientesNuevos> {
  const p = periodosClientes(o.ahora, o.tz);
  const corrimiento = `${-o.tz} minutes`;
  // Desde el primer instante del mes pasado en la hora local, pasado a la hora de la base (UTC).
  const desdeUtc = new Date(Date.parse(`${p.mesPasado}T00:00:00Z`) + o.tz * 60_000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
  const zonaSql = o.zona ? ' AND u.zona_id = ?3' : '';
  const base = o.zona ? [corrimiento, desdeUtc, o.zona] : [corrimiento, desdeUtc];
  let k = base.length;
  const alSql = o.alcance.sql.replace(/\?/g, () => `?${++k}`);
  // Desde los 30 días: la lista va hasta un mes atrás, los más nuevos primero.
  const desdeLista = new Date(Date.parse(`${p.hoy}T00:00:00Z`) - 29 * 86_400_000 + o.tz * 60_000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
  const baseLista = o.zona ? [corrimiento, desdeLista, o.zona] : [corrimiento, desdeLista];
  const soloSinCelular = o.sinCelular ? ` AND ${SIN_CELULAR_SQL}` : '';
  const [grupos, filas, sinCel] = await db.batch([
    db
      .prepare(
        `SELECT date(u.creado_en, ?1) AS dia, ${CLAVE_CIUDAD_SQL} AS clave, u.zona_id AS zona,
                ${NOMBRE_CIUDAD_SQL} AS ciudad, ${SIN_SERVICIO_SQL} AS sin_servicio, COUNT(*) AS n
           FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id
          WHERE u.rol = 'cliente' AND ${CUENTA_REAL_SQL} AND u.creado_en >= ?2${zonaSql}${alSql}
          GROUP BY dia, clave`,
      )
      .bind(...base, ...o.alcance.valores),
    db
      .prepare(
        `SELECT u.id, u.nombre, datetime(u.creado_en, ?1) AS alta, u.zona_id AS zona,
                ${NOMBRE_CIUDAD_SQL} AS ciudad, ${SIN_SERVICIO_SQL} AS sin_servicio,
                ${ORIGEN_SQL} AS origen,
                u.telefono, u.telefono_canonico, u.creado_en AS creado,
                CASE WHEN u.telefono_verificado_en IS NOT NULL THEN 1 ELSE 0 END AS verificado,
                COALESCE(u.activo, 1) AS activo,
                EXISTS (SELECT 1 FROM saldo_bienvenida_pendiente bp WHERE bp.cliente_id = u.id) AS en_espera,
                datetime((SELECT MIN(f) FROM (
                   SELECT MIN(p.creado_en) AS f FROM pedidos p WHERE p.cliente_id = u.id AND +p.estado = 'entregado'
                   UNION ALL
                   SELECT MIN(op.creado_en) FROM operaciones op WHERE op.cliente_id = u.id AND +op.estado_general = 'terminada')), ?1) AS primer,
                datetime((SELECT l.creado_en FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida' ORDER BY l.creado_en LIMIT 1), ?1) AS regalo_fecha,
                (SELECT l.monto_inicial FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida' ORDER BY l.creado_en LIMIT 1) AS regalo_monto,
                (SELECT l.moneda FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida' ORDER BY l.creado_en LIMIT 1) AS regalo_moneda
           FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id
          WHERE u.rol = 'cliente' AND ${CUENTA_REAL_SQL} AND u.creado_en >= ?2${zonaSql}${alSql}${soloSinCelular}
          ORDER BY u.creado_en DESC
          LIMIT ${Math.max(1, Math.min(200, Math.floor(o.limite)))}`,
      )
      .bind(...baseLista, ...o.alcance.valores),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM usuarios u
          WHERE u.rol = 'cliente' AND ${CUENTA_REAL_SQL} AND u.creado_en >= ?2${zonaSql}${alSql}
            AND ${SIN_CELULAR_SQL} AND ?1 IS NOT NULL`,
      )
      .bind(...baseLista, ...o.alcance.valores),
  ]);

  const total = vacios();
  let sinCiudad7d = 0;
  const hace7 = new Date(Date.parse(`${p.hoy}T00:00:00Z`) - 6 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const ciudades = new Map<string, ClientesNuevos['porCiudad'][number]>();
  for (const g of (grupos?.results ?? []) as {
    dia: string;
    clave: string | null;
    zona: string | null;
    ciudad: string | null;
    sin_servicio: number;
    n: number;
  }[]) {
    const n = Number(g.n ?? 0);
    const c = ciudades.get(g.clave ?? '') ?? {
      zonaId: g.zona,
      ciudad: g.clave ? g.ciudad : null,
      sinServicio: Number(g.sin_servicio) === 1,
      ...vacios(),
    };
    for (const t of [total, c]) {
      if (g.dia === p.hoy) t.hoy += n;
      if (g.dia === p.ayer) t.ayer += n;
      if (g.dia >= p.semana && g.dia <= p.hoy) t.semana += n;
      if (g.dia >= p.mes && g.dia <= p.hoy) t.mes += n;
      if (g.dia >= p.mesPasado && g.dia < p.mes) t.mesPasado += n;
    }
    ciudades.set(g.clave ?? '', c);
    if (!g.clave && g.dia >= hace7) sinCiudad7d += n;
  }

  type Fila = {
    id: string;
    nombre: string;
    alta: string;
    zona: string | null;
    ciudad: string | null;
    sin_servicio: number;
    origen: OrigenCampana;
    telefono: string | null;
    telefono_canonico: string | null;
    creado: string | null;
    verificado: number;
    activo: number;
    en_espera: number;
    primer: string | null;
    regalo_fecha: string | null;
    regalo_monto: number | null;
    regalo_moneda: string | null;
  };
  const lista = (filas?.results ?? []) as Fila[];
  const bonos = await bonosDeClientes(db, lista);

  return {
    periodos: p,
    total,
    porCiudad: [...ciudades.values()].sort((a, z) => z.mes - a.mes || z.mesPasado - a.mesPasado),
    lista: lista.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      alta: f.alta,
      zonaId: f.zona,
      ciudad: f.ciudad,
      sinServicio: Number(f.sin_servicio) === 1,
      origen: f.origen,
      celularVerificado: Number(f.verificado) === 1,
      activo: Number(f.activo) === 1,
      primerPedido: f.primer,
      bono: bonos.get(f.id)!,
    })),
    sinCiudad7d,
    sinCelular30d: Number((sinCel?.results?.[0] as { n?: number } | undefined)?.n ?? 0),
  };
}

/** Lo que hace falta de cada cliente para decir su regalo de bienvenida (la lista y la ficha). */
export type FilaBono = {
  id: string;
  /** C-FIN-BONO-12DIC: cuándo nació la cuenta (UTC, como lo guarda la base). */
  creado?: string | null;
  zona: string | null;
  telefono: string | null;
  telefono_canonico: string | null;
  verificado: number;
  en_espera: number;
  regalo_fecha: string | null;
  regalo_monto: number | null;
  regalo_moneda: string | null;
};

/**
 * El regalo de bienvenida de cada cliente: entregado con su fecha, pendiente con su motivo o por qué no
 * le toca. Una sola pieza para la lista de clientes nuevos y la ficha del cliente. Solo lee.
 */
export async function bonosDeClientes(
  db: D1Database,
  lista: FilaBono[],
): Promise<Map<string, BonoBienvenida>> {
  const cfg = await leerRegaloTodas(db);
  const corte = await corteBono(db, 'clientes');
  // ¿Cabe todavía un regalo? El de todas las cuentas (su presupuesto) y el de cada ciudad (presupuesto
  // y tope de 24 horas). Si ninguno cabe, el regalo NO llega solo: la pantalla lo dice (nunca «en camino»).
  const zonas = [...new Set(lista.map((f) => f.zona).filter((z): z is string => !!z))];
  const [todas, ...reglasCiudad] = await db.batch([
    db.prepare(`SELECT ${SQL_GASTADO} AS gastado`),
    ...zonas.map((z) =>
      db
        .prepare(
          `SELECT r.zona_id, r.encendida, r.monto, r.presupuesto, r.tope_diario,
                  (SELECT COALESCE(SUM(l.monto_inicial - l.vencido), 0) FROM saldo_cliente_lotes l WHERE l.regla_id = r.id) AS gastado,
                  (SELECT COALESCE(SUM(l.monto_inicial), 0) FROM saldo_cliente_lotes l
                    WHERE l.regla_id = r.id AND l.creado_en > datetime('now', '-1 day')) AS dia
             FROM saldo_reglas_regalo r WHERE r.tipo = 'bienvenida' AND r.zona_id = ?`,
        )
        .bind(z),
    ),
  ]);
  const gastadoTodas = Number(
    (todas?.results?.[0] as { gastado?: number } | undefined)?.gastado ?? 0,
  );
  const todasCabe = cfg.activo && gastadoTodas + cfg.monto <= cfg.presupuesto;
  // C-LETRERO-BONO-POR-ZONA (12 dic 2026): la regla de la ciudad cuenta solo si está ENCENDIDA, y el
  // monto que se promete es el de ESA regla. Una regla apagada (El Vigía desde el 11 dic) no promete nada.
  const ciudadEncendida = new Map<string, number>();
  for (const r of reglasCiudad)
    for (const f of (r?.results ?? []) as {
      zona_id: string;
      encendida: number;
      monto: number;
      presupuesto: number;
      tope_diario: number | null;
      gastado: number;
      dia: number;
    }[])
      if (Number(f.encendida) === 1) ciudadEncendida.set(f.zona_id, Number(f.monto));
  // Los confirmados sin regalo: ¿su celular ya lo recibió en otra cuenta? (uno por número)
  const sinRegalo = lista.filter((f) => !f.regalo_fecha && f.verificado);
  const huellas = new Map<string, string>();
  for (const f of sinRegalo) {
    const h = await huellaTelefono(f.telefono_canonico ?? f.telefono);
    if (h) huellas.set(f.id, h);
  }
  const usados = new Set<string>();
  if (huellas.size) {
    const hs = [...new Set(huellas.values())];
    const { results } = await db
      .prepare(
        `SELECT telefono, cliente_id FROM saldo_bienvenidas WHERE telefono IN (${hs.map(() => '?').join(',')})`,
      )
      .bind(...hs)
      .all<{ telefono: string; cliente_id: string }>();
    for (const [id, h] of huellas)
      if (results.some((r) => r.telefono === h && r.cliente_id !== id)) usados.add(id);
  }

  const bonoDe = (f: FilaBono): BonoBienvenida => {
    if (f.regalo_fecha)
      return {
        estado: 'entregado',
        monto: Number(f.regalo_monto ?? 0),
        moneda: f.regalo_moneda ?? 'USD',
        fecha: f.regalo_fecha,
        manual: false,
      };
    // C-FIN-BONO-12DIC: desde el corte (o con el plazo vencido) ya no le llega, y así se dice.
    const fin = motivoFinBono(f.creado, corte);
    if (fin) return { estado: 'sin_derecho', motivo: fin };
    const deCiudad = f.zona ? ciudadEncendida.get(f.zona) : undefined;
    if (!cfg.activo && deCiudad === undefined)
      return { estado: 'sin_derecho', motivo: 'regalo_apagado' };
    // El monto real: el de la regla encendida de su ciudad; si no hay, el de todas las cuentas.
    const monto = deCiudad ?? cfg.monto;
    if (!f.verificado)
      return { estado: 'pendiente', motivo: 'falta_celular', monto, moneda: 'USD' };
    if (usados.has(f.id))
      return { estado: 'sin_derecho', motivo: 'celular_ya_usado', monto, moneda: 'USD' };
    // C-REGALO-EN-ESPERA: el tope del día de su ciudad estaba lleno; el reloj se lo da apenas quepa.
    if (Number(f.en_espera) === 1)
      return { estado: 'pendiente', motivo: 'en_espera', monto, moneda: 'USD' };
    // El reloj entrega el de todas las cuentas cada minuto mientras quede presupuesto.
    if (todasCabe) return { estado: 'pendiente', motivo: 'en_camino', monto, moneda: 'USD' };
    // Confirmado y sin regalo, sin presupuesto para todas: el de su ciudad ya no alcanzó (tope de 24
    // horas o presupuesto) cuando confirmó. No llega solo.
    return { estado: 'pendiente', motivo: 'tope_ciudad', monto, moneda: 'USD' };
  };

  return new Map(lista.map((f) => [f.id, bonoDe(f)]));
}

/** Las columnas de `FilaBono` sobre `u` (usuarios), con la fecha del regalo corrida por `corrimiento`. */
export const COLUMNAS_BONO_SQL = (
  corrimiento: string,
) => `u.id, u.zona_id AS zona, u.telefono, u.telefono_canonico, u.creado_en AS creado,
  CASE WHEN u.telefono_verificado_en IS NOT NULL THEN 1 ELSE 0 END AS verificado,
  EXISTS (SELECT 1 FROM saldo_bienvenida_pendiente bp WHERE bp.cliente_id = u.id) AS en_espera,
  datetime((SELECT l.creado_en FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida' ORDER BY l.creado_en LIMIT 1), '${corrimiento}') AS regalo_fecha,
  (SELECT l.monto_inicial FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida' ORDER BY l.creado_en LIMIT 1) AS regalo_monto,
  (SELECT l.moneda FROM saldo_cliente_lotes l WHERE l.cliente_id = u.id AND l.origen = 'bienvenida' ORDER BY l.creado_en LIMIT 1) AS regalo_moneda`;
