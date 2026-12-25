import { alertarCanario } from './canario';
import { LISTA_CELDAS, baseDeCelda, celdasEncendidas } from './celdas';
import type { Env } from './env';
import { SATURACION } from './estadoPublico';

/**
 * C-MEDIDOR-BASES (16 dic 2026, fase cero F0-4, autorizada por Richard) — todos los países.
 * Cada minuto el reloj mira lo que pesa cada base (`vueltaMedidor`): conductores en línea, viajes y
 * pedidos de la última hora, tamaño y rechazos, todo por índice. Una vez por hora, de fondo, cuenta
 * las cuentas (`cuentasMedidor`: lee la tabla entera, por eso no va cada minuto). Guarda lo más alto
 * de cada hora (`medidor_bases`, en la base central) y avisa al equipo cuando una cifra llega al 70 %
 * de su tope. Los topes los pone el equipo en Configuración («Topes del medidor»); sin tope, la cifra
 * se cuenta pero no avisa.
 */

export const CLAVE_TOPES_MEDIDOR = 'medidor_topes';
/** La pieza de la salud y del canario que lleva el estado del medidor. */
export const PIEZA_CAPACIDAD = 'capacidad';
/** Avisa desde el 70 % de un tope y se calma por debajo del 60 %: así no avisa en cada vaivén. */
export const AVISO_DESDE = 0.7;
export const CALMA_BAJO = 0.6;
/** Días de historia que se guardan (una fila por base y por hora). */
export const DIAS_HISTORIA = 90;
/**
 * Conductor en línea: interruptor encendido y ubicación de los últimos 5 minutos. Con la app abierta
 * la ubicación late cada 2 minutos aunque esté quieto (C-LATIDO-UBICACION): quien la tiene abierta
 * cuenta aunque se salte un latido. «Conectados» es la cuenta larga (2 horas), como la de la salud.
 */
export const MINUTOS_EN_LINEA = 5;
export const MINUTOS_CONECTADO = 120;

export const MEDIDAS = ['conductores', 'viajesHora', 'cuentas', 'tamanoGb'] as const;
export type Medida = (typeof MEDIDAS)[number];
export type TopesMedidor = Record<Medida, number | null>;
/** Sin tope, el medidor cuenta pero no avisa. El tamaño nace con 7 GB: avisa cerca de los 5 GB. */
export const TOPES_POR_DEFECTO: TopesMedidor = {
  conductores: null,
  viajesHora: null,
  cuentas: null,
  tamanoGb: 7,
};
/** Lo más alto que admite cada tope (una base de la nube guarda hasta 10 GB). */
export const TOPE_MAXIMO: Record<Medida, number> = {
  conductores: 1_000_000,
  viajesHora: 10_000_000,
  cuentas: 100_000_000,
  tamanoGb: 10,
};

/** Los topes guardados; lo ilegible o fuera de rango vuelve al de siempre. */
export function leerTopes(valor: string | null | undefined): TopesMedidor {
  let guardados: Record<string, unknown> = {};
  if (valor)
    try {
      const x: unknown = JSON.parse(valor);
      if (x && typeof x === 'object') guardados = x as Record<string, unknown>;
    } catch (e) {
      console.error('medidor: los topes guardados no se pueden leer; se usan los de siempre', e);
    }
  const guardado = new Map(Object.entries(guardados));
  /** Un tope: el guardado si es bueno; `null` guardado = sin tope; si falta o es malo, el de siempre. */
  const tope = (m: Medida, deSiempre: number | null, maximo: number): number | null => {
    if (!guardado.has(m)) return deSiempre;
    const v = guardado.get(m);
    if (v === null) return null;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= maximo) return v;
    console.error(
      `medidor: el tope guardado de ${m} no sirve (${String(v)}); se usa el de siempre`,
    );
    return deSiempre;
  };
  return {
    conductores: tope('conductores', TOPES_POR_DEFECTO.conductores, TOPE_MAXIMO.conductores),
    viajesHora: tope('viajesHora', TOPES_POR_DEFECTO.viajesHora, TOPE_MAXIMO.viajesHora),
    cuentas: tope('cuentas', TOPES_POR_DEFECTO.cuentas, TOPE_MAXIMO.cuentas),
    tamanoGb: tope('tamanoGb', TOPES_POR_DEFECTO.tamanoGb, TOPE_MAXIMO.tamanoGb),
  };
}

export async function topesDe(db: D1Database): Promise<TopesMedidor> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_TOPES_MEDIDOR)
    .first<{ valor: string }>();
  return leerTopes(f?.valor);
}

export type LecturaBase = {
  base: string;
  responde: boolean;
  /** Interruptor encendido y ubicación de los últimos 5 minutos. */
  conductores: number;
  /** Interruptor encendido con señal en las últimas 2 horas. */
  conectados: number;
  /** Viajes, envíos y pedidos creados en la última hora. */
  viajesHora: number;
  /** null: no se cuentan cada minuto (las cuenta `cuentasMedidor`, una vez por hora). */
  cuentas: number | null;
  tamanoMb: number;
  /** Rechazos por base ocupada en el último minuto: sirven para avisar, no para contar. */
  rechazos: number;
  ms: number;
};

const TIPOS_OPERACION = "('viaje_pasajero', 'envio_paquete', 'compra_encargo', 'pedido_comercio')";

/** Una sola ida a la base: todo por índice. Las cuentas no: leen la tabla entera (van por hora). */
export async function medirBase(base: string, db: D1Database): Promise<LecturaBase> {
  const t0 = Date.now();
  const vacia: LecturaBase = {
    base,
    responde: false,
    conductores: 0,
    conectados: 0,
    viajesHora: 0,
    cuentas: null,
    tamanoMb: 0,
    rechazos: 0,
    ms: 0,
  };
  try {
    const r = await db.batch([
      db
        .prepare(
          `SELECT COALESCE(SUM(ubicacion_en > datetime('now', ?1)), 0) AS en_linea, COUNT(*) AS conectados
             FROM repartidores
            WHERE conectado = 1 AND ubicacion_en IS NOT NULL AND ubicacion_en > datetime('now', ?2)`,
        )
        .bind(`-${MINUTOS_EN_LINEA} minutes`, `-${MINUTOS_CONECTADO} minutes`),
      db.prepare(
        `SELECT (SELECT COUNT(*) FROM operaciones
                  WHERE tipo_operacion IN ${TIPOS_OPERACION} AND creado_en > datetime('now', '-60 minutes'))
              + (SELECT COUNT(*) FROM pedidos WHERE creado_en > datetime('now', '-60 minutes')) AS n`,
      ),
      db.prepare(
        `SELECT mensaje FROM errores_servidor
          WHERE creado_en > datetime('now', '-1 minutes') ORDER BY creado_en DESC LIMIT 200`,
      ),
    ]);
    const fila = (i: number) => (r.at(i)?.results?.[0] ?? {}) as Record<string, unknown>;
    const numero = (x: unknown) => Number(x ?? 0) || 0;
    const tamano = Math.max(0, ...r.map((x) => numero(x.meta?.size_after)));
    return {
      base,
      responde: true,
      conductores: numero(fila(0).en_linea),
      conectados: numero(fila(0).conectados),
      viajesHora: numero(fila(1).n),
      cuentas: null,
      tamanoMb: Math.round(tamano / (1024 * 1024)),
      rechazos: ((r[2]?.results ?? []) as { mensaje?: string }[]).filter((e) =>
        SATURACION.test(e.mensaje ?? ''),
      ).length,
      ms: Date.now() - t0,
    };
  } catch (e) {
    console.error(`medidor: la base ${base} no respondió`, e);
    return { ...vacia, ms: Date.now() - t0 };
  }
}

/** La central y cada base por estado encendida que tenga su base conectada. */
export function basesAMedir(env: Env, central: D1Database): { base: string; db: D1Database }[] {
  const encendidas = celdasEncendidas(env);
  const lista = [{ base: 'central', db: central }];
  for (const celda of LISTA_CELDAS) {
    if (!encendidas.has(celda)) continue;
    const db = baseDeCelda(env, celda);
    if (db && db !== central) lista.push({ base: celda, db });
  }
  return lista;
}

/** La hora de una medición, como se guarda: «AAAA-MM-DDTHH». */
export const horaDe = (ms: number) => new Date(ms).toISOString().slice(0, 13);

export type Proporcion = {
  base: string;
  medida: Medida;
  valor: number;
  tope: number;
  parte: number;
};

/** Cuánto de cada tope lleva cada base (solo las medidas con tope). */
export function proporciones(
  lecturas: (Pick<LecturaBase, 'base' | 'conductores' | 'viajesHora' | 'tamanoMb'> & {
    cuentas: number | null;
  })[],
  topes: TopesMedidor,
): Proporcion[] {
  const salida: Proporcion[] = [];
  for (const l of lecturas) {
    const pares: [Medida, number | null, number | null][] = [
      ['conductores', l.conductores, topes.conductores],
      ['viajesHora', l.viajesHora, topes.viajesHora],
      ['cuentas', l.cuentas, topes.cuentas],
      ['tamanoGb', l.tamanoMb / 1024, topes.tamanoGb],
    ];
    for (const [medida, valor, tope] of pares) {
      if (tope === null || valor === null) continue;
      salida.push({ base: l.base, medida, valor, tope, parte: valor / tope });
    }
  }
  return salida.sort((a, b) => b.parte - a.parte);
}

const NOMBRE_MEDIDA: Record<Medida, string> = {
  conductores: 'conductores en línea',
  viajesHora: 'viajes y pedidos por hora',
  cuentas: 'cuentas',
  tamanoGb: 'tamaño (GB)',
};
/** Con coma decimal, como se escribe en español. */
const redondo = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace('.', ','));

/** El texto del aviso al equipo: cada medida que pasó del 70 %, de la más llena a la menos. */
export function textoDelAviso(altas: Proporcion[]): string {
  return [
    'Una o más bases llegaron al 70 % de un tope del medidor:',
    ...altas.map(
      (p) =>
        `· Base ${p.base}: ${NOMBRE_MEDIDA[p.medida]} ${redondo(p.valor)} de ${redondo(p.tope)} (${Math.round(p.parte * 100)} %).`,
    ),
    'Lo ves en el panel, en Resumen → «Capacidad de las bases». Los topes se cambian en Configuración → «Topes del medidor».',
  ].join('\n');
}

/**
 * Las últimas cuentas contadas de cada base (las cuenta `cuentasMedidor` una vez por hora). Mira las
 * últimas tres horas: si el reloj se saltó una, sigue valiendo la anterior.
 */
async function ultimasCuentas(central: D1Database, ahora: number): Promise<Map<string, number>> {
  const r = await central
    .prepare(
      'SELECT base, cuentas FROM medidor_bases WHERE hora >= ? AND cuentas IS NOT NULL ORDER BY hora',
    )
    .bind(horaDe(ahora - 2 * 3_600_000))
    .all<{ base: string; cuentas: number }>();
  // En orden de hora: la última de cada base pisa a las anteriores.
  return new Map(r.results.map((f) => [f.base, f.cuentas]));
}

/**
 * La vuelta de cada minuto: mide cada base, guarda lo más alto de la hora (escribe solo si una cifra
 * sube) y avisa al equipo una sola vez al pasar del 70 % de un tope y otra al bajar del 60 %. Las
 * cuentas no se cuentan aquí: se usan las últimas que dejó `cuentasMedidor`.
 */
export async function vueltaMedidor(
  env: Env,
  central: D1Database,
  ahora = Date.now(),
): Promise<{ bases: number; escrituras: number; estado: 'ok' | 'error' | 'igual' }> {
  // C-MEDIDOR-SOLO-EN-LA-CENTRAL: la vuelta del reloj de un estado no vuelve a medirlas todas.
  if (env.DB_CENTRAL && env.DB_CENTRAL !== central)
    return { bases: 0, escrituras: 0, estado: 'igual' };
  const hora = horaDe(ahora);
  const [topes, cuentas] = await Promise.all([topesDe(central), ultimasCuentas(central, ahora)]);
  const lecturas = await Promise.all(basesAMedir(env, central).map((b) => medirBase(b.base, b.db)));
  let escrituras = 0;
  const guardar = lecturas
    .filter((l) => l.responde)
    .map((l) =>
      central
        .prepare(
          `INSERT INTO medidor_bases (hora, base, conductores, viajes_hora, tamano_mb, rechazos)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6)
           ON CONFLICT(hora, base) DO UPDATE SET
             conductores = max(conductores, excluded.conductores),
             viajes_hora = max(viajes_hora, excluded.viajes_hora),
             tamano_mb = max(tamano_mb, excluded.tamano_mb),
             rechazos = rechazos + excluded.rechazos
           WHERE excluded.conductores > conductores OR excluded.viajes_hora > viajes_hora
              OR excluded.tamano_mb > tamano_mb OR excluded.rechazos > 0`,
        )
        .bind(hora, l.base, l.conductores, l.viajesHora, l.tamanoMb, l.rechazos),
    );
  if (guardar.length)
    for (const r of await central.batch(guardar)) escrituras += Number(r.meta?.changes ?? 0);

  const partes = proporciones(
    lecturas.filter((l) => l.responde).map((l) => ({ ...l, cuentas: cuentas.get(l.base) ?? null })),
    topes,
  );
  const altas = partes.filter((p) => p.parte >= AVISO_DESDE);
  // Una base que no respondió no deja decir «todo bien»: eso lo vigila la salud de la base.
  const todasRespondieron = lecturas.every((l) => l.responde);
  const estado = altas.length
    ? 'error'
    : todasRespondieron && partes.every((p) => p.parte < CALMA_BAJO)
      ? 'ok'
      : 'igual';
  // Entre el 60 y el 70 % se queda como estaba: ni avisa ni se calma.
  if (estado !== 'igual')
    await alertarCanario(
      env,
      central,
      { [PIEZA_CAPACIDAD]: estado },
      estado === 'error'
        ? { [PIEZA_CAPACIDAD]: textoDelAviso(altas) }
        : { [PIEZA_CAPACIDAD]: 'Todas las bases quedaron por debajo del 60 % de sus topes.' },
    );
  return { bases: lecturas.length, escrituras, estado };
}

/** Las cuentas de una base: lee la tabla entera, por eso va una vez por hora. null si no respondió. */
async function contarCuentas(base: string, db: D1Database): Promise<number | null> {
  try {
    const f = await db.prepare('SELECT COUNT(*) AS n FROM usuarios').first<{ n: number }>();
    return Number(f?.n ?? 0) || 0;
  } catch (e) {
    console.error(`medidor: no se pudieron contar las cuentas de la base ${base}`, e);
    return null;
  }
}

/**
 * La tarea de cada hora (de fondo, en su minuto): cuenta las cuentas de cada base y las deja en la fila
 * de la hora, de donde las toma la vuelta de cada minuto para el aviso. Una vez al día (en la hora de
 * las 03 UTC) borra la historia de más de 90 días.
 */
export async function cuentasMedidor(
  env: Env,
  central: D1Database,
  ahora = Date.now(),
): Promise<{ bases: number; contadas: number; escrituras: number }> {
  if (env.DB_CENTRAL && env.DB_CENTRAL !== central) return { bases: 0, contadas: 0, escrituras: 0 };
  const hora = horaDe(ahora);
  const conteos = await Promise.all(
    basesAMedir(env, central).map(async (b) => ({
      base: b.base,
      n: await contarCuentas(b.base, b.db),
    })),
  );
  const contadas = conteos.filter((c): c is { base: string; n: number } => c.n !== null);
  const guardar = contadas.map((c) =>
    central
      .prepare(
        `INSERT INTO medidor_bases (hora, base, cuentas) VALUES (?1, ?2, ?3)
         ON CONFLICT(hora, base) DO UPDATE SET cuentas = excluded.cuentas
         WHERE cuentas IS NULL OR excluded.cuentas > cuentas`,
      )
      .bind(hora, c.base, c.n),
  );
  if (hora.endsWith('T03'))
    guardar.push(
      central
        .prepare('DELETE FROM medidor_bases WHERE hora < ?')
        .bind(horaDe(ahora - DIAS_HISTORIA * 86_400_000)),
    );
  let escrituras = 0;
  if (guardar.length)
    for (const r of await central.batch(guardar)) escrituras += Number(r.meta?.changes ?? 0);
  return { bases: conteos.length, contadas: contadas.length, escrituras };
}

export type FilaHistoria = {
  hora: string;
  base: string;
  conductores: number;
  viajesHora: number;
  /** null: esa hora todavía no se contaron. */
  cuentas: number | null;
  tamanoMb: number;
  rechazos: number;
};

/**
 * Lo que ve el equipo en el Resumen: cada base medida ahora (mirar no escribe y no cuenta las
 * cuentas: toma las últimas contadas), lo más alto de las últimas 24 horas y los topes.
 */
export async function leerMedidor(env: Env, central: D1Database, ahora = Date.now()) {
  const desde = horaDe(ahora - 23 * 3_600_000);
  const [topes, historia, estado] = await Promise.all([
    topesDe(central),
    central
      .prepare(
        `SELECT hora, base, conductores, viajes_hora AS viajesHora, cuentas, tamano_mb AS tamanoMb, rechazos
           FROM medidor_bases WHERE hora >= ? ORDER BY hora`,
      )
      .bind(desde)
      .all<FilaHistoria>()
      .then((r) => r.results),
    central
      .prepare('SELECT estado FROM alertas_canario WHERE pieza = ?')
      .bind(PIEZA_CAPACIDAD)
      .first<{ estado: string }>(),
  ]);
  const lecturas = await Promise.all(basesAMedir(env, central).map((b) => medirBase(b.base, b.db)));
  const bases = lecturas.map((l) => {
    const suyas = historia.filter((f) => f.base === l.base);
    const pico = (de: (f: FilaHistoria) => unknown) =>
      suyas.reduce((m, f) => Math.max(m, Number(de(f)) || 0), 0);
    // Las cuentas: las últimas contadas (una vez por hora), no las de la fila recién abierta.
    const contada = suyas.filter((f) => f.cuentas !== null).at(-1);
    return {
      ...l,
      cuentas: contada ? contada.cuentas : null,
      picos24h: {
        conductores: pico((f) => f.conductores),
        viajesHora: pico((f) => f.viajesHora),
        cuentas: pico((f) => f.cuentas),
        tamanoMb: pico((f) => f.tamanoMb),
        rechazos: suyas.reduce((s, f) => s + (Number(f.rechazos) || 0), 0),
      },
    };
  });
  return {
    medidoEn: new Date(ahora).toISOString(),
    avisoDesde: AVISO_DESDE,
    topes,
    estado: (estado?.estado === 'error' ? 'error' : estado ? 'ok' : 'pendiente') as
      'ok' | 'error' | 'pendiente',
    bases,
  };
}

/** La pieza de la salud: lo que decidió el medidor en su última vuelta (sin medir otra vez). */
export async function saludCapacidad(db: D1Database): Promise<'ok' | 'error' | 'pendiente'> {
  const f = await db
    .prepare('SELECT estado FROM alertas_canario WHERE pieza = ?')
    .bind(PIEZA_CAPACIDAD)
    .first<{ estado: string }>();
  return !f ? 'pendiente' : f.estado === 'error' ? 'error' : 'ok';
}
