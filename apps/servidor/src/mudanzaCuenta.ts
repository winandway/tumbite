import type { Celda } from './celdas';
import {
  DINERO_DE_LA_CUENTA,
  NO_SE_MUDAN,
  TABLAS_GLOBALES,
  type Tabla,
  comillas,
  disparadores,
  dondeLlaves,
  huellas,
  leerTablas,
  llaveFila,
  ordenDeCopia,
  valorLlaves,
} from './mudanza';

/**
 * C-MODO-VISITANTE (18 dic 2026, orden de Richard): «una persona se baja del avión en cualquier lugar,
 * prende la aplicación y ya pidió un carro». La CUENTA VIAJA CON LA PERSONA: cuando una cuenta pide o se
 * conecta en otro estado, ella, su sesión y su dinero se mudan juntos a la base de ese estado. Así el saldo
 * vive siempre en UNA base (C-DINERO-SIGUE-A-LA-CUENTA) y ningún cobro cruza de una base a otra; la
 * operación nace en la base del estado donde empieza y la ven sus conductores.
 *
 * Es la mudanza de un estado (mudanza.ts) para una sola cuenta, en pocas idas a la base:
 * 1. PLAN por lotes: la cuenta y lo que es suyo (su perfil de conductor, sus vehículos, sus direcciones, su
 *    dinero…). Lo que tiene zona (viajes, pedidos, comercios, tickets…) es del LUGAR y se queda.
 * 2. COPIA en una transacción (sin disparadores mientras dura, como la mudanza de un estado).
 * 3. VERIFICACIÓN fila por fila con la misma huella.
 * 4. SESIONES y DIRECTORIO en la central: el token de siempre sigue entrando.
 * 5. QUITAR del origen lo mudado; lo que el lugar sigue nombrando (la cuenta en sus viajes viejos) queda
 *    como reflejo, sin clave con la que entrar.
 * 6. BARRIDO: si en el medio entró dinero a su nombre en el origen, se muda también (nunca queda partido).
 */

/**
 * Tablas con zona que son de la PERSONA, no del lugar: viajan con ella. La cuenta misma (usuarios) tiene
 * zona y es la primera: si contara como «del lugar», todo lo que cuelga de ella (su identidad, su
 * vehículo, sus documentos) se quedaría atrás y el conductor no podría conectarse donde llega.
 */
const PERFIL_CON_ZONA: ReadonlySet<string> = new Set(['usuarios', 'repartidores']);

/**
 * Cuentas que NO viajan: las que manejan algo del lugar (un comercio, una zona de Gerente, un equipo, un
 * agente, una flota, una empresa, una franquicia) y el equipo interno. Su panel lee lo de su zona en su
 * base; si pidieran en otro estado, su pedido va donde vive su cuenta (como hoy).
 */
const ANCLAS_DE_LA_CUENTA: ReadonlyArray<[string, string]> = [
  ['restaurantes', 'dueno_id'],
  ['gerentes_zona', 'usuario_id'],
  ['equipos', 'lider_id'],
  ['agentes', 'usuario_id'],
  ['socios_flota', 'usuario_id'],
  ['franquicias', 'dueno_id'],
  ['equipo_cuentas', 'usuario_id'],
];

let memoria: { tablas: Map<string, Tabla>; orden: string[]; hasta: number } | null = null;
/** La forma de las tablas (igual en todas las bases: el esquema es uno), con memoria de 10 minutos. */
async function forma(db: D1Database) {
  if (memoria && memoria.hasta > Date.now()) return memoria;
  const tablas = await leerTablas(db);
  const orden = ordenDeCopia(tablas).filter(
    (n) => !NO_SE_MUDAN.has(n) && !TABLAS_GLOBALES.includes(n),
  );
  memoria = { tablas, orden, hasta: Date.now() + 600_000 };
  return memoria;
}
export function olvidarFormaDeTablas() {
  memoria = null;
}

type Filas = Map<string, Map<string, Record<string, unknown>>>;
export type PlanCuenta = {
  /** Tabla → filas que se mudan (llave → fila entera). */
  mudar: Filas;
  /** Tabla → filas de otro dueño que la copia necesita en el destino (sus llaves foráneas). */
  reflejos: Filas;
  /** Tabla → llaves mudadas que algo que se queda sigue nombrando: quedan en el origen como reflejo. */
  quedan: Map<string, Set<string>>;
  orden: string[];
  tablas: Map<string, Tabla>;
};

const sel = (t: Tabla) => (t.llave[0] === 'rowid' ? 'rowid AS rowid, *' : '*');
const poner = (m: Filas, n: string, k: string, f: Record<string, unknown>) => {
  const s = m.get(n) ?? new Map<string, Record<string, unknown>>();
  s.set(k, f);
  m.set(n, s);
};

/** Por qué una cuenta no viaja (null = puede viajar). */
export type NoViaja =
  'no_existe' | 'reflejo' | 'papel' | 'maneja_un_lugar' | 'en_curso' | 'pendiente' | 'deuda';

/**
 * C-MODO-VISITANTE · nada abierto en el origen (Gerencia, 18 dic 2026): una cuenta no se muda mientras en
 * su base quede algo a medias que se cierra allí: un pedido sin entregar, un cobro retenido en la tarjeta,
 * una liquidación por capturar, una recarga o un retiro por confirmar, o una deuda por cobrar. La operación
 * nueva espera con un mensaje amable y la cuenta se muda cuando eso se cierre. [tabla, motivo, condición
 * con ?1 = la cuenta].
 */
const ABIERTO_EN_EL_ORIGEN: readonly (readonly [string, NoViaja, string])[] = [
  [
    'pedidos',
    'en_curso',
    "(cliente_id = ?1 OR repartidor_id = ?1) AND estado NOT IN ('entregado', 'cancelado')",
  ],
  [
    'cobros_viaje',
    'pendiente',
    "estado IN ('pendiente', 'autorizado') AND operacion_id IN (SELECT id FROM operaciones WHERE cliente_id = ?1)",
  ],
  [
    'liquidaciones',
    'pendiente',
    "estado IN ('pendiente', 'capturando', 'reintentar', 'revision') AND pedido_id IN (SELECT id FROM pedidos WHERE cliente_id = ?1 OR repartidor_id = ?1)",
  ],
  ['recargas', 'pendiente', "usuario_id = ?1 AND estado = 'pendiente'"],
  [
    'retiros',
    'pendiente',
    "usuario_id = ?1 AND estado IN ('pendiente', 'enviando', 'reintentar', 'revision')",
  ],
  ['retiros_pago_movil', 'pendiente', "conductor_id = ?1 AND estado = 'pendiente'"],
  ['recargas_pago_movil', 'pendiente', "conductor_id = ?1 AND estado = 'pendiente'"],
  ['deudas_pasajero', 'deuda', "cliente_id = ?1 AND estado = 'pendiente'"],
];

/** ¿Esta cuenta puede viajar? (no maneja nada del lugar, no es del equipo y no tiene nada en curso). */
export async function porQueNoViaja(db: D1Database, cuentaId: string): Promise<NoViaja | null> {
  const hay = new Set(
    (
      await db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all<{ name: string }>()
    ).results.map((r) => r.name),
  );
  const anclas = ANCLAS_DE_LA_CUENTA.filter(([t]) => hay.has(t));
  const abiertos = ABIERTO_EN_EL_ORIGEN.filter(([t]) => hay.has(t));
  const r = await db.batch([
    db.prepare('SELECT rol, clave_hash FROM usuarios WHERE id = ?').bind(cuentaId),
    // Con un viaje o pedido en curso no se muda: termina donde empezó.
    db
      .prepare(
        `SELECT 1 AS si FROM operaciones WHERE (cliente_id = ?1 OR conductor_id = ?1)
           AND estado_general IN ('pago_pendiente', 'buscando', 'asignada', 'en_curso') LIMIT 1`,
      )
      .bind(cuentaId),
    ...anclas.map(([t, c]) =>
      db
        .prepare(`SELECT 1 AS si FROM ${comillas(t)} WHERE ${comillas(c)} = ? LIMIT 1`)
        .bind(cuentaId),
    ),
    ...abiertos.map(([t, , donde]) =>
      db.prepare(`SELECT 1 AS si FROM ${comillas(t)} WHERE ${donde} LIMIT 1`).bind(cuentaId),
    ),
  ]);
  const u = r.at(0)?.results?.[0] as { rol?: string; clave_hash?: string } | undefined;
  if (!u) return 'no_existe';
  if (u.clave_hash === '!reflejo') return 'reflejo';
  if (u.rol !== 'cliente' && u.rol !== 'repartidor') return 'papel';
  const deAnclas = r.slice(2, 2 + anclas.length);
  if (!deAnclas.every((x) => !x.results?.length)) return 'maneja_un_lugar';
  if (r.at(1)?.results?.length) return 'en_curso';
  const abierto = abiertos.find((_, i) => r.at(2 + anclas.length + i)?.results?.length);
  return abierto ? abierto[1] : null;
}

export async function puedeViajar(db: D1Database, cuentaId: string): Promise<boolean> {
  return (await porQueNoViaja(db, cuentaId)) === null;
}

/**
 * El plan de una cuenta, por lotes: cada vuelta busca, en una sola ida a la base, las filas que nombran
 * a lo ya mudado, y decide cuáles son de la cuenta con la misma regla que la mudanza de un estado (la
 * primera referencia con valor decide), salvo que aquí la zona solo ancla lo que es del LUGAR.
 */
export async function planDeCuenta(origen: D1Database, cuentaId: string): Promise<PlanCuenta> {
  const { tablas, orden } = await forma(origen);
  const mudar: Filas = new Map();
  /** Del LUGAR: tiene zona y no es el perfil de la persona (viajes, pedidos, comercios, tickets…). */
  const esDelLugar = (n: string) => {
    const t = tablas.get(n);
    return Boolean(
      t && t.columnas.includes('zona_id') && !PERFIL_CON_ZONA.has(n) && !DINERO_DE_LA_CUENTA.has(n),
    );
  };
  const yo = await origen
    .prepare('SELECT * FROM usuarios WHERE id = ?')
    .bind(cuentaId)
    .first<Record<string, unknown>>();
  if (!yo) throw new Error('la cuenta no está en esa base');
  // Un reflejo nunca se muda: pisaría la cuenta de verdad con una sin clave.
  if (yo.clave_hash === '!reflejo') throw new Error('la cuenta ya no vive en esa base');
  poner(mudar, 'usuarios', cuentaId, yo);

  // ¿Esta fila es de la cuenta? Dinero: solo su columna de cuenta. Con zona (y no es perfil): del lugar.
  // Lo demás: la primera referencia de dueño con valor decide.
  const esMia = (n: string, f: Record<string, unknown>): boolean | null => {
    const t = tablas.get(n)!;
    const cuenta = DINERO_DE_LA_CUENTA.get(n);
    if (cuenta) return Reflect.get(f, cuenta) === cuentaId;
    if (n === 'usuarios') return false;
    if (esDelLugar(n)) return false;
    // Lo que nombra algo del lugar (una oferta de un viaje, un mensaje de un pedido) se queda con él.
    for (const r of t.referencias) {
      const v = f[r.columna];
      if (r.dueno && v !== null && v !== undefined && v !== '' && esDelLugar(r.tabla)) return false;
    }
    for (const r of t.referencias) {
      if (!r.dueno) continue;
      // Un catálogo fijo (el servicio, la zona) o una tabla que nunca se muda no dice de quién es la
      // fila: la habilitación de Moto es del conductor, no del catálogo de servicios.
      if (TABLAS_GLOBALES.includes(r.tabla) || NO_SE_MUDAN.has(r.tabla)) continue;
      const v = f[r.columna];
      if (v === null || v === undefined || v === '') continue;
      const destino = tablas.get(r.tabla);
      if (!destino) return false;
      const filas = mudar.get(r.tabla);
      if (!filas) return null;
      if (destino.llave.length === 1 && destino.llave[0] === r.columnaDestino)
        return filas.has(String(v)) ? true : null;
      for (const g of filas.values()) if (g[r.columnaDestino] === v) return true;
      return null;
    }
    return false;
  };

  let frente = new Map<string, Set<string>>([['usuarios', new Set([cuentaId])]]);
  const pendientes = new Map<string, Map<string, Record<string, unknown>>>();
  for (let vuelta = 0; vuelta < 8 && frente.size; vuelta++) {
    const consultas: { n: string; s: D1PreparedStatement }[] = [];
    for (const n of orden) {
      const t = tablas.get(n)!;
      if (esDelLugar(n)) continue;
      for (const r of t.referencias) {
        if (!r.dueno || !frente.has(r.tabla)) continue;
        const destino = tablas.get(r.tabla)!;
        const valores =
          destino.llave.length === 1 && destino.llave[0] === r.columnaDestino
            ? [...frente.get(r.tabla)!]
            : [...frente.get(r.tabla)!].map((k) =>
                String(mudar.get(r.tabla)?.get(k)?.[r.columnaDestino] ?? ''),
              );
        consultas.push({
          n,
          s: origen
            .prepare(
              `SELECT ${sel(t)} FROM ${comillas(n)} WHERE ${comillas(r.columna)} IN (SELECT value FROM json_each(?))`,
            )
            .bind(JSON.stringify(valores)),
        });
      }
    }
    for (let i = 0; i < consultas.length; i += 50) {
      const parte = consultas.slice(i, i + 50);
      const r = await origen.batch(parte.map((c) => c.s));
      parte.forEach((c, j) => {
        const t = tablas.get(c.n)!;
        for (const f of (r.at(j)?.results ?? []) as Record<string, unknown>[]) {
          const k = llaveFila(t, f);
          if (mudar.get(c.n)?.has(k)) continue;
          const s = pendientes.get(c.n) ?? new Map<string, Record<string, unknown>>();
          s.set(k, f);
          pendientes.set(c.n, s);
        }
      });
    }
    // Se decide hasta que nada cambie: una fila puede depender de otra hallada en esta misma vuelta.
    const nuevo = new Map<string, Set<string>>();
    for (let cambios = 1; cambios;) {
      cambios = 0;
      for (const [n, filas] of pendientes)
        for (const [k, f] of filas) {
          if (esMia(n, f) !== true) continue;
          poner(mudar, n, k, f);
          filas.delete(k);
          const s = nuevo.get(n) ?? new Set<string>();
          s.add(k);
          nuevo.set(n, s);
          cambios++;
        }
    }
    frente = nuevo;
  }

  // Reflejos: lo que nombra una fila mudada y no se muda (el equipo de su Gerente, quien lo invitó…).
  const reflejos: Filas = new Map();
  let buscar = new Map<string, Set<string>>();
  const anotarFaltantes = (n: string, f: Record<string, unknown>) => {
    for (const r of tablas.get(n)!.referencias) {
      const destino = tablas.get(r.tabla);
      const v = f[r.columna];
      if (!destino || v === null || v === undefined || v === '') continue;
      if (NO_SE_MUDAN.has(r.tabla) || TABLAS_GLOBALES.includes(r.tabla)) continue;
      if (destino.llave.length !== 1 || destino.llave[0] !== r.columnaDestino) continue;
      const k = String(v);
      if (mudar.get(r.tabla)?.has(k) || reflejos.get(r.tabla)?.has(k)) continue;
      const s = buscar.get(r.tabla) ?? new Set<string>();
      s.add(k);
      buscar.set(r.tabla, s);
    }
  };
  for (const [n, filas] of mudar) for (const f of filas.values()) anotarFaltantes(n, f);
  for (let vuelta = 0; vuelta < 6 && buscar.size; vuelta++) {
    const lista = [...buscar];
    buscar = new Map();
    const r = await origen.batch(
      lista.map(([n, ks]) =>
        origen
          .prepare(
            `SELECT ${sel(tablas.get(n)!)} FROM ${comillas(n)} WHERE ${dondeLlaves(tablas.get(n)!)}`,
          )
          .bind(valorLlaves(tablas.get(n)!, [...ks])),
      ),
    );
    lista.forEach(([n], i) => {
      for (const f of (r.at(i)?.results ?? []) as Record<string, unknown>[]) {
        const k = llaveFila(tablas.get(n)!, f);
        if (reflejos.get(n)?.has(k)) continue;
        poner(reflejos, n, k, f);
        anotarFaltantes(n, f);
      }
    });
  }

  // Lo mudado que algo que SE QUEDA sigue nombrando (sus viajes viejos nombran a la cuenta y su
  // vehículo): queda en el origen como reflejo. El dinero nunca: nada lo nombra (lo cuida una prueba).
  const quedan = new Map<string, Set<string>>();
  const preguntas: { n: string; tabla: string; s: D1PreparedStatement }[] = [];
  for (const n of orden) {
    const t = tablas.get(n)!;
    for (const r of t.referencias) {
      const movidas = mudar.get(r.tabla);
      if (!movidas || DINERO_DE_LA_CUENTA.has(r.tabla)) continue;
      const destino = tablas.get(r.tabla)!;
      if (destino.llave.length !== 1 || destino.llave[0] !== r.columnaDestino) continue;
      preguntas.push({
        n,
        tabla: r.tabla,
        s: origen
          .prepare(
            `SELECT ${sel(t)} FROM ${comillas(n)} WHERE ${comillas(r.columna)} IN (SELECT value FROM json_each(?))`,
          )
          .bind(JSON.stringify([...movidas.keys()])),
      });
      // Se guarda qué columna nombra a qué: se mira abajo fila por fila.
      Reflect.set(preguntas[preguntas.length - 1]!, 'columna', r.columna);
    }
  }
  for (let i = 0; i < preguntas.length; i += 50) {
    const parte = preguntas.slice(i, i + 50);
    const r = await origen.batch(parte.map((p) => p.s));
    parte.forEach((p, j) => {
      const t = tablas.get(p.n)!;
      const columna = Reflect.get(p, 'columna') as string;
      for (const f of (r.at(j)?.results ?? []) as Record<string, unknown>[]) {
        if (mudar.get(p.n)?.has(llaveFila(t, f))) continue;
        const s = quedan.get(p.tabla) ?? new Set<string>();
        s.add(String(Reflect.get(f, columna)));
        quedan.set(p.tabla, s);
      }
    });
  }
  // La cuenta siempre queda como reflejo en el origen (sus viajes viejos, sus avisos, el historial).
  const qu = quedan.get('usuarios') ?? new Set<string>();
  qu.add(cuentaId);
  quedan.set('usuarios', qu);
  return { mudar, reflejos, quedan, orden, tablas };
}

/** Las sentencias que escriben unas filas (las mismas reglas que `escribirFilas` de la mudanza). */
function escribir(
  destino: D1Database,
  t: Tabla,
  filas: Record<string, unknown>[],
  reflejo: boolean,
) {
  if (!filas.length) return [];
  const conRowid = t.llave[0] === 'rowid';
  const cols = conRowid ? ['rowid', ...t.columnas] : t.columnas;
  const extraer = cols
    .map((c) =>
      reflejo && t.nombre === 'usuarios' && c === 'clave_hash'
        ? `'!reflejo'`
        : `json_extract(value, '${`$.${JSON.stringify(c)}`.replace(/'/g, "''")}')`,
    )
    .join(', ');
  const lista = cols.map((c) => (c === 'rowid' ? 'rowid' : comillas(c))).join(', ');
  const resto = t.columnas.filter((c) => !t.llave.includes(c));
  const conflicto =
    reflejo || conRowid
      ? ' ON CONFLICT DO NOTHING'
      : resto.length
        ? ` ON CONFLICT(${t.llave.map(comillas).join(', ')}) DO UPDATE SET ${resto.map((c) => `${comillas(c)} = excluded.${comillas(c)}`).join(', ')}`
        : ' ON CONFLICT DO NOTHING';
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < filas.length; i += 200)
    out.push(
      destino
        .prepare(
          `INSERT INTO ${comillas(t.nombre)} (${lista}) SELECT ${extraer} FROM json_each(?) WHERE true${conflicto}`,
        )
        .bind(JSON.stringify(filas.slice(i, i + 200))),
    );
  return out;
}

/** Corre unas sentencias en UNA transacción, sin disparadores mientras dura (como la mudanza). */
async function sinDisparadores(db: D1Database, sentencias: D1PreparedStatement[]) {
  if (!sentencias.length) return;
  const disp = await disparadores(db);
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = on'),
    ...disp.map((d) => db.prepare(`DROP TRIGGER IF EXISTS ${comillas(d.name)}`)),
    ...sentencias,
    ...disp.map((d) => db.prepare(d.sql)),
  ]);
}

export type Bases = {
  central: D1Database;
  origen: D1Database;
  destino: D1Database;
  /** La celda del origen (sin dato: la central), para el registro de la regla de calma. */
  celdaOrigen?: Celda | null;
};

/**
 * C-MODO-VISITANTE · regla de calma (Gerencia, 18 dic 2026). Uber no deja trabajar en dos mercados a la
 * vez y su cambio de ciudad tarda días; aquí la cuenta del conductor se muda sola al aceptar su primer
 * viaje en otro estado, pero como mucho una vez cada `mudanza_calma_horas` (config de la central, 12 por
 * defecto, de 0 a 168). Devuelve cuántos minutos le faltan (0 = puede mudarse ya).
 */
export const HORAS_CALMA_POR_DEFECTO = 12;

export async function minutosDeCalma(central: D1Database, cuentaId: string): Promise<number> {
  const f = await central
    .prepare(
      `SELECT CAST(ROUND((julianday(m.ultima_en) - julianday('now')) * 1440
                + 60 * COALESCE((SELECT CAST(valor AS REAL) FROM config WHERE clave = 'mudanza_calma_horas'), ?2)) AS INTEGER) AS faltan
         FROM mudanzas_cuenta m WHERE m.usuario_id = ?1`,
    )
    .bind(cuentaId, HORAS_CALMA_POR_DEFECTO)
    .first<{ faltan: number | null }>();
  const faltan = Number(f?.faltan ?? 0);
  return Math.max(0, Math.min(faltan, 168 * 60));
}
export type ResultadoCuenta = {
  filas: number;
  tablas: number;
  reflejos: number;
  sesiones: number;
  barrido: number;
  ms: number;
};

/**
 * Muda UNA cuenta de una base a otra. `celdaDestino` null = la central. Si algo no queda igual, no quita
 * nada del origen y lanza el error (la cuenta sigue entera donde estaba).
 */
export async function mudarCuenta(
  bases: Bases,
  cuentaId: string,
  celdaDestino: Celda | null,
): Promise<ResultadoCuenta> {
  const t0 = Date.now();
  const { origen, destino, central } = bases;
  const plan = await planDeCuenta(origen, cuentaId);
  const { tablas, orden } = plan;

  // 2. Copia: primero los reflejos (sin pisar lo que ya esté), después lo propio (pisando un reflejo).
  const copia: D1PreparedStatement[] = [];
  for (const n of orden) {
    const r = plan.reflejos.get(n);
    if (r) copia.push(...escribir(destino, tablas.get(n)!, [...r.values()], true));
  }
  for (const n of orden) {
    const m = plan.mudar.get(n);
    if (m) copia.push(...escribir(destino, tablas.get(n)!, [...m.values()], false));
  }
  // Lo que en el destino era reflejo de esta cuenta y ahora llega de verdad deja de serlo.
  for (const [n, m] of plan.mudar)
    copia.push(
      destino
        .prepare(
          'DELETE FROM filas_reflejo WHERE tabla = ? AND llave IN (SELECT value FROM json_each(?))',
        )
        .bind(n, JSON.stringify([...m.keys()])),
    );
  for (const [n, r] of plan.reflejos)
    copia.push(
      destino
        .prepare(
          'INSERT OR IGNORE INTO filas_reflejo (tabla, llave) SELECT ?, value FROM json_each(?)',
        )
        .bind(n, JSON.stringify([...r.keys()])),
    );
  await sinDisparadores(destino, copia);

  // 3. Verificación: cada fila mudada, la misma huella en las dos bases.
  for (const [n, m] of plan.mudar) {
    const t = tablas.get(n)!;
    const ks = [...m.keys()];
    const [a, b] = await Promise.all([huellas(origen, t, ks), huellas(destino, t, ks)]);
    const malas = ks.filter((k) => a.get(k) !== b.get(k));
    if (malas.length)
      throw new Error(`la copia de ${n} no quedó igual (${malas.length} filas); no se quitó nada`);
  }

  // 4. Sesiones y directorio. La central anota dónde vive cada token de la cuenta, también el que
  // nació con el prefijo de otro estado: la entrada lo mira antes que el prefijo.
  const { results: sesiones } = await origen
    .prepare('SELECT * FROM sesiones WHERE usuario_id = ?')
    .bind(cuentaId)
    .all<Record<string, unknown>>();
  if (sesiones.length) {
    const t = tablas.get('sesiones');
    if (t) await sinDisparadores(destino, escribir(destino, t, sesiones, false));
    await central
      .prepare(
        'INSERT OR REPLACE INTO sesiones_en_celda (id, celda) SELECT value, ? FROM json_each(?)',
      )
      .bind(celdaDestino ?? 'CENTRAL', JSON.stringify(sesiones.map((s) => String(s.id))))
      .run();
  }
  const yo = plan.mudar.get('usuarios')!.get(cuentaId)!;
  await (
    celdaDestino
      ? central
          .prepare(
            `INSERT INTO directorio_cuentas (usuario_id, celda, correo, telefono) VALUES (?, ?, ?, ?)
             ON CONFLICT(usuario_id) DO UPDATE SET celda = excluded.celda, correo = excluded.correo,
               telefono = excluded.telefono`,
          )
          .bind(
            cuentaId,
            celdaDestino,
            String(yo.correo ?? ''),
            (yo.telefono as string | null) ?? null,
          )
      : central.prepare('DELETE FROM directorio_cuentas WHERE usuario_id = ?').bind(cuentaId)
  ).run();

  // C-DESPACHO-VISITANTE: la visita era de la base vieja; la próxima ubicación la anota de nuevo si hace falta.
  await central.prepare('DELETE FROM visitas_conductor WHERE usuario_id = ?').bind(cuentaId).run();
  // C-MODO-VISITANTE · regla de calma: la central anota cuándo se mudó y entre qué bases.
  await central
    .prepare(
      `INSERT INTO mudanzas_cuenta (usuario_id, desde, hacia) VALUES (?, ?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET desde = excluded.desde, hacia = excluded.hacia,
         veces = veces + 1, ultima_en = datetime('now')`,
    )
    .bind(cuentaId, bases.celdaOrigen ?? 'CENTRAL', celdaDestino ?? 'CENTRAL')
    .run();

  // 5. Quitar del origen, hijos primero; lo que se queda nombrando a algo mudado, como reflejo.
  const quitar: D1PreparedStatement[] = [
    origen.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(cuentaId),
  ];
  for (const n of [...orden].reverse()) {
    const m = plan.mudar.get(n);
    if (!m) continue;
    const t = tablas.get(n)!;
    const quedan = plan.quedan.get(n) ?? new Set<string>();
    const fuera = [...m.keys()].filter((k) => !quedan.has(k));
    for (let i = 0; i < fuera.length; i += 500)
      quitar.push(
        origen
          .prepare(`DELETE FROM ${comillas(n)} WHERE ${dondeLlaves(t)}`)
          .bind(valorLlaves(t, fuera.slice(i, i + 500))),
      );
    const reflejar = [...m.keys()].filter((k) => quedan.has(k));
    if (!reflejar.length) continue;
    if (n === 'usuarios')
      quitar.push(
        origen
          .prepare(
            `UPDATE usuarios SET clave_hash = '!reflejo' WHERE id IN (SELECT value FROM json_each(?))`,
          )
          .bind(JSON.stringify(reflejar)),
      );
    quitar.push(
      origen
        .prepare(
          'INSERT OR IGNORE INTO filas_reflejo (tabla, llave) SELECT ?, value FROM json_each(?)',
        )
        .bind(n, JSON.stringify(reflejar)),
    );
  }
  await sinDisparadores(origen, quitar);

  // 6. Barrido: dinero que entró a su nombre en el origen mientras se mudaba (un cobro del reloj, por
  // ejemplo) se muda también. Nunca queda partido.
  let barrido = 0;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const tardio = await dineroDeLaCuenta(origen, tablas, cuentaId);
    if (!tardio.size) break;
    const copiar: D1PreparedStatement[] = [];
    const borrar: D1PreparedStatement[] = [];
    for (const [n, filas] of tardio) {
      const t = tablas.get(n)!;
      copiar.push(...escribir(destino, t, [...filas.values()], false));
      borrar.push(
        origen
          .prepare(`DELETE FROM ${comillas(n)} WHERE ${dondeLlaves(t)}`)
          .bind(valorLlaves(t, [...filas.keys()])),
      );
      barrido += filas.size;
    }
    await sinDisparadores(destino, copiar);
    await sinDisparadores(origen, borrar);
  }

  let filas = 0;
  for (const m of plan.mudar.values()) filas += m.size;
  let reflejos = 0;
  for (const m of plan.reflejos.values()) reflejos += m.size;
  return {
    filas,
    tablas: plan.mudar.size,
    reflejos,
    sesiones: sesiones.length,
    barrido,
    ms: Date.now() - t0,
  };
}

/** El dinero a nombre de una cuenta en una base (tabla → llave → fila). */
async function dineroDeLaCuenta(db: D1Database, tablas: Map<string, Tabla>, cuentaId: string) {
  const lista = [...DINERO_DE_LA_CUENTA].filter(([n]) => tablas.has(n));
  const r = await db.batch(
    lista.map(([n, c]) =>
      db
        .prepare(`SELECT ${sel(tablas.get(n)!)} FROM ${comillas(n)} WHERE ${comillas(c)} = ?`)
        .bind(cuentaId),
    ),
  );
  const out: Filas = new Map();
  lista.forEach(([n], i) => {
    for (const f of (r.at(i)?.results ?? []) as Record<string, unknown>[])
      poner(out, n, llaveFila(tablas.get(n)!, f), f);
  });
  return out;
}
