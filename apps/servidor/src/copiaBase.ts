/**
 * C-COPIA-A-SU-HORA (16 dic 2026, fase cero F0-9, autorizada por Richard) — todos los países · servidor.
 *
 * La copia de seguridad de la base, a su hora y por partes.
 *
 * - **A su hora.** La empieza el reloj de cada minuto (el de Cloudflare) a las 08:00 UTC en punto, la
 *   misma hora que pedía GitHub, cuyo reloj se atrasa horas y a veces no corre. GitHub sigue de
 *   respaldo: pide la copia en cada vuelta y el servidor solo la hace si desde las 08:00 no empezó
 *   ninguna completa.
 * - **Por partes.** Cada vuelta del reloj copia unos segundos y unas cuantas filas y guarda por dónde
 *   va; la siguiente sigue desde ahí. Así nunca llega al corte de los 25 segundos del reloj ni al
 *   presupuesto de filas de su vuelta (C-PRESUPUESTO-FILAS). Las tablas chicas van juntas en una
 *   sola llamada a la base; una tabla grande va en partes (`tabla.json`, `tabla.p2.json`, …) y la
 *   restauración las junta.
 * - **Marca de copia completa.** Cada carpeta del día lleva `_copia.json`: «en_curso» mientras se
 *   copia y «completa», con la hora de inicio y la de fin, al terminar. La salud solo cuenta las
 *   completas: una copia cortada a la mitad ya no pasa por buena.
 * - **Un solo copiador a la vez.** El turno vive en `config` (`respaldo_copia`) y vence solo.
 * - **Nunca se borra una copia buena antes de tener otra.** Si la carpeta del día ya tiene una copia
 *   completa (o una de antes, o una marca ilegible), la nueva va a su propia carpeta con la hora
 *   (`AAAA-MM-DD-HHMMSS`). Solo se rehace en el sitio una copia que quedó a medias.
 * - **El fallo se anota en la base**, no en la memoria de una instancia: todas lo ven igual y el
 *   siguiente paso que sale bien lo borra (sin alarmas que se prenden y apagan según la instancia).
 * - **No es una foto de un instante.** «Completa» quiere decir que están todas las tablas; entre la
 *   primera y la última pasan unos minutos. La vuelta cuenta las llaves rotas que eso pueda dejar.
 * - **Interruptor.** `respaldo_por_reloj` = '0' apaga la copia del reloj: queda solo GitHub, como antes.
 */
import type { Env } from './env';
import { esHoraPico } from './reloj';
import { filasSinOrigenCierre } from './recorridoGps';

/** La hora de la copia (UTC): la misma de antes (`reloj.yml`, `0 8 * * *`), ahora en punto. */
export const HORA_COPIA_UTC = 8;
/** Puerta de salida de la fase cero: menos de 25 horas entre una copia completa y la siguiente. */
export const HORAS_MAXIMAS_ENTRE_COPIAS = 25;
/** Una copia empezada hace más que esto se da por abandonada y se empieza otra. */
const HORAS_PARA_ABANDONAR = 6;
export const DIAS_QUE_SE_GUARDAN = 30;

export const CLAVE_COPIA = 'respaldo_copia';
export const CLAVE_COPIA_RELOJ = 'respaldo_por_reloj';
/**
 * La marca de una vuelta (restauración) a medias: mientras esté, nadie copia (C-VUELTA-POR-PARTES). No
 * vence sola: una base a medio restaurar no se copia como si fuera buena; la salud se pone en rojo a
 * las 25 horas sin copia y la vuelta se termina (o se pide otra vez desde cero y se termina).
 */
export const CLAVE_VUELTA = 'respaldo_vuelta';
/** Un plan de vuelta sin terminar más viejo que esto ya no se sigue: se empieza de cero. */
export const HORAS_VUELTA_VIGENTE = 6;
/** Un fallo de la copia anotado hace más que esto ya no pone la salud en rojo (la regla de 25 h sí). */
const MINUTOS_FALLO_VIGENTE = 60;
export const MARCA_COPIA = '_copia.json';
/** Las sesiones no se respaldan: son tokens vivos y volverían a servir si alguien leyera el archivo. */
export const NO_SE_RESPALDAN = new Set(['sesiones']);

/** Lo que hace el reloj en una vuelta: unos segundos y unas filas; lo demás, en la siguiente. */
export const PRESUPUESTO_VUELTA_COPIA = { ms: 7_000, filas: 60_000 };
/** Lo que hace GitHub o una copia a pedido en una sola llamada (sin el corte del reloj). */
export const PRESUPUESTO_LLAMADA_COPIA = { ms: 10 * 60_000, filas: Number.POSITIVE_INFINITY };

/** Cuántas tablas van juntas en una llamada a la base, y hasta cuántas filas cuenta como chica. */
export const TABLAS_POR_TANDA = 60;
export const FILAS_TABLA_CHICA = 200;
/** Filas de cada parte de una tabla grande. */
export const FILAS_POR_PARTE = 10_000;
const SUBIDAS_A_LA_VEZ = 6;

/** La columna con la que se pagina por rowid; se quita antes de guardar. */
const COLUMNA_FILA = '__fila_de_la_copia';
const NOMBRE_TABLA = /^[a-z][a-z_]*$/;
/** La fila sin la columna de paginar, y el rowid que traía (sin acceso por nombre variable). */
const sinColumnaFila = (f: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(f).filter(([k]) => k !== COLUMNA_FILA));
const rowidDe = (f: Record<string, unknown> | undefined) =>
  f ? Number(new Map(Object.entries(f)).get(COLUMNA_FILA)) : Number.NaN;
const NOMBRE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const NOMBRE_DIA_CON_HORA = /^\d{4}-\d{2}-\d{2}-\d{6}$/;
/** La carpeta de una copia: el día, o el día y la hora si ese día ya tenía una copia completa. */
export const esCarpetaDeCopia = (nombre: string) =>
  NOMBRE_DIA.test(nombre) || NOMBRE_DIA_CON_HORA.test(nombre);
const JSON_META = { httpMetadata: { contentType: 'application/json' } };

export type OrigenCopia = 'reloj' | 'github' | 'a_pedido';

export type CopiaHecha = {
  dia: string;
  empezada: string;
  terminada: string;
  tablas: number | null;
  filas: number | null;
  origen: string | null;
};

type Avance = {
  dia: string;
  empezada: string;
  origen: OrigenCopia;
  /** La tabla que sigue (en orden de nombre); vacío = desde la primera. */
  siguiente: string;
  /** Si `siguiente` es grande y va por partes: el último rowid copiado y la parte que sigue. */
  enPartes: boolean;
  desde: number;
  /** En una tabla sin rowid, la llave primaria de la última fila copiada (se pagina por ella). */
  desdeLlave?: unknown[];
  parte: number;
  /** Las tablas grandes ya copiadas y cuántas partes tiene cada una. */
  partes: Record<string, number>;
  tablas: number;
  filas: number;
};

type FalloCopia = { cuando: string; motivo: string };
type EstadoCopia = {
  avance?: Avance;
  ultima?: CopiaHecha;
  dueno?: string;
  hasta?: string;
  /** El último fallo (lo borra el siguiente paso que sale bien). */
  error?: FalloCopia;
};
/**
 * La marca de una vuelta (restauración) en `config`: la escribe `vueltaCopia.ts` al vaciar la base,
 * la adelanta en cada lote (en la misma transacción) y la borra el último, al volver a crear los
 * disparadores.
 */
export type MarcaVuelta = { plan: string; dia: string; hechos: number; filas: number };

type Marca = {
  estado: 'en_curso' | 'completa';
  empezada: string;
  terminada?: string;
  tablas?: number;
  filas?: number;
  /** Cuántos archivos de tablas tiene la copia: la vuelta no restaura una a la que le falte uno. */
  archivos?: number;
  origen?: string;
};

type Limites = { ms: number; filas: number };
export type OpcionesCopia = {
  tablasPorTanda?: number;
  filasTablaChica?: number;
  filasPorParte?: number;
  ahora?: () => Date;
};

// ---------------------------------------------------------------------------------------------
// El almacén de las copias

/**
 * El almacén donde viven las copias de ESTE sitio. Las vistas previas comparten un mismo almacén
 * (C-VISTA-PREVIA-RAMA): cada una guarda las suyas bajo su propio nombre, para que una copia de una
 * nunca borre ni se mezcle con la de otra. Producción y el sitio de pruebas usan el suyo tal cual.
 */
export function almacenDeCopias(
  env: Pick<Env, 'BUCKET' | 'VISTA_PREVIA_BASE' | 'CELDA'>,
): R2Bucket | undefined {
  const b = env.BUCKET;
  if (!b) return b;
  const vista = env.VISTA_PREVIA_BASE;
  // C-BASE-POR-PAIS: cada estado guarda sus copias aparte (`respaldos-celdas/<CELDA>/…`), con las
  // mismas claves de adentro; así la copia, la vuelta, la salud y el panel quedan por estado y la
  // copia de un estado nunca cae en `respaldos/` de la central.
  const celda =
    env.CELDA && (/^[A-Z]{2}$/.test(env.CELDA) || /^[A-Z]{2}-[A-Z]{3}$/.test(env.CELDA))
      ? env.CELDA
      : null;
  if (!vista && !celda) return b;
  return almacenConPrefijo(
    b,
    `${vista ? `vistas-previas/${vista}/` : ''}${celda ? `respaldos-celdas/${celda}/` : ''}`,
  );
}

/** El almacén visto desde una carpeta: las claves de adentro no llevan el prefijo. */
export function almacenConPrefijo(b: R2Bucket, pre: string): R2Bucket {
  const quitar = (k: string) => (k.startsWith(pre) ? k.slice(pre.length) : k);
  const vistaDelAlmacen = {
    put: (k: string, v: string, o?: R2PutOptions) => b.put(pre + k, v, o),
    get: (k: string) => b.get(pre + k),
    head: (k: string) => b.head(pre + k),
    delete: (k: string | string[]) => b.delete(Array.isArray(k) ? k.map((x) => pre + x) : pre + k),
    list: async (o?: R2ListOptions) => {
      const r = await b.list({ ...o, prefix: pre + (o?.prefix ?? '') });
      return {
        ...r,
        // Solo lo que usa la copia: la clave (sin el nombre de la vista previa) y la hora de subida.
        objects: r.objects.map((x) => ({ key: quitar(x.key), uploaded: x.uploaded, size: x.size })),
        delimitedPrefixes: (r.delimitedPrefixes ?? []).map(quitar),
      };
    },
  };
  return vistaDelAlmacen as unknown as R2Bucket;
}

// ---------------------------------------------------------------------------------------------
// Cuándo toca y cómo está (sin escribir nada)

/** La última hora de copia (08:00 UTC) que ya pasó. */
export function ultimaHoraDeCopia(ahora: Date): number {
  const hoy = Date.UTC(
    ahora.getUTCFullYear(),
    ahora.getUTCMonth(),
    ahora.getUTCDate(),
    HORA_COPIA_UTC,
  );
  return ahora.getTime() >= hoy ? hoy : hoy - 86_400_000;
}

/** ¿Hace falta una copia? Sí, si ninguna completa empezó desde la última hora de copia. */
export function copiaPendiente(ultima: Pick<CopiaHecha, 'empezada'> | null, ahora: Date): boolean {
  if (!ultima) return true;
  const empezada = Date.parse(ultima.empezada);
  return !Number.isFinite(empezada) || empezada < ultimaHoraDeCopia(ahora);
}

/**
 * La pieza «respaldo» de la salud: «ok» si la última copia completa terminó hace menos de 25 horas,
 * «error» (rojo, avisa al equipo) si es más vieja, «atrasado» si el almacén nunca tuvo una.
 */
export function estadoCopia(
  ultima: Pick<CopiaHecha, 'terminada'> | null,
  ahora = new Date(),
): 'ok' | 'atrasado' | 'error' {
  if (!ultima) return 'atrasado';
  const edad = ahora.getTime() - Date.parse(ultima.terminada);
  return edad < HORAS_MAXIMAS_ENTRE_COPIAS * 3_600_000 ? 'ok' : 'error';
}

/**
 * Las carpetas de copia (`AAAA-MM-DD` o `AAAA-MM-DD-HHMMSS`), de la más nueva a la más vieja: en
 * orden de texto, la del día va antes que las de ese mismo día con hora.
 */
async function diasConCopia(almacen: R2Bucket): Promise<string[]> {
  const dias = new Set<string>();
  let cursor: string | undefined;
  do {
    const lista = await almacen.list({ prefix: 'respaldos/', delimiter: '/', cursor });
    const claves = [...(lista.delimitedPrefixes ?? []), ...lista.objects.map((o) => o.key)];
    for (const k of claves) {
      const dia = k.split('/')[1] ?? '';
      if (esCarpetaDeCopia(dia)) dias.add(dia);
    }
    cursor = lista.truncated ? lista.cursor : undefined;
  } while (cursor);
  return [...dias].sort().reverse();
}

async function leerMarca(almacen: R2Bucket, dia: string): Promise<Marca | 'rota' | null> {
  const o = await almacen.get(`respaldos/${dia}/${MARCA_COPIA}`);
  if (!o) return null;
  try {
    return JSON.parse(await new Response(o.body).text()) as Marca;
  } catch (e) {
    // Nunca en silencio: una marca ilegible no cuenta como copia completa.
    console.error('copia: marca ilegible', dia, e);
    return 'rota';
  }
}

/**
 * Una carpeta de antes de C-COPIA-A-SU-HORA (sin marca): cuenta como hecha, con la hora de sus
 * archivos y nunca más tarde que el final de su día.
 */
async function copiaDeAntes(almacen: R2Bucket, dia: string): Promise<CopiaHecha | null> {
  // Las de antes siempre usaron la carpeta del día; una carpeta con hora sin marca no es una copia.
  if (!NOMBRE_DIA.test(dia)) return null;
  let primera = Number.POSITIVE_INFINITY;
  let ultima = Number.NEGATIVE_INFINITY;
  let archivos = 0;
  let cursor: string | undefined;
  do {
    const lista = await almacen.list({ prefix: `respaldos/${dia}/`, cursor });
    for (const o of lista.objects) {
      archivos++;
      const t = o.uploaded instanceof Date ? o.uploaded.getTime() : Number.NaN;
      if (Number.isFinite(t)) {
        primera = Math.min(primera, t);
        ultima = Math.max(ultima, t);
      }
    }
    cursor = lista.truncated ? lista.cursor : undefined;
  } while (cursor);
  if (!archivos) return null;
  const inicioDia = Date.parse(`${dia}T00:00:00.000Z`);
  const finDia = Date.parse(`${dia}T23:59:59.999Z`);
  const fin = Number.isFinite(ultima) ? Math.min(ultima, finDia) : finDia;
  const inicio = Number.isFinite(primera) ? Math.max(Math.min(primera, fin), inicioDia) : inicioDia;
  return {
    dia,
    empezada: new Date(inicio).toISOString(),
    terminada: new Date(fin).toISOString(),
    tablas: null,
    filas: null,
    origen: null,
  };
}

/**
 * La última copia COMPLETA que hay de verdad en el almacén (C-RESPALDO-REAL), o null. Una carpeta
 * con su copia en curso, cortada o con la marca ilegible no cuenta: se mira la anterior.
 */
export async function ultimaCopiaCompleta(almacen: R2Bucket): Promise<CopiaHecha | null> {
  for (const dia of await diasConCopia(almacen)) {
    const marca = await leerMarca(almacen, dia);
    if (marca === null) {
      const antes = await copiaDeAntes(almacen, dia);
      if (antes) return antes;
      continue;
    }
    if (marca === 'rota' || marca.estado !== 'completa' || !marca.terminada) continue;
    return {
      dia,
      empezada: marca.empezada,
      terminada: marca.terminada,
      tablas: marca.tablas ?? null,
      filas: marca.filas ?? null,
      origen: marca.origen ?? null,
    };
  }
  return null;
}

function leerJson<T>(valor: string | undefined, que: string): T | undefined {
  if (!valor) return undefined;
  try {
    return JSON.parse(valor) as T;
  } catch (e) {
    console.error(`copia: ${que} ilegible`, e);
    return undefined;
  }
}

/** El estado de la copia y la marca de una vuelta en curso, en una sola lectura. */
async function leerEstados(db: D1Database): Promise<{ estado: EstadoCopia; vuelta?: MarcaVuelta }> {
  const { results } = await db
    .prepare('SELECT clave, valor FROM config WHERE clave IN (?, ?)')
    .bind(CLAVE_COPIA, CLAVE_VUELTA)
    .all<{ clave: string; valor: string }>();
  const valor = (clave: string) => results.find((f) => f.clave === clave)?.valor;
  return {
    estado: leerJson<EstadoCopia>(valor(CLAVE_COPIA), 'estado') ?? {},
    vuelta: leerJson<MarcaVuelta>(valor(CLAVE_VUELTA), 'marca de la vuelta'),
  };
}

const reciente = (iso: string | undefined, horas: number, ahora: Date) =>
  Boolean(iso) && ahora.getTime() - Date.parse(iso ?? '') < horas * 3_600_000;

/** Una copia que avanza (por la hora, sin mirar el almacén): una más vieja se da por abandonada. */
const avanceReciente = (a: Avance | undefined, ahora: Date) =>
  reciente(a?.empezada, HORAS_PARA_ABANDONAR, ahora);

/**
 * Anota en la base que la copia falló, para todas las instancias (antes vivía en la memoria de una
 * sola: la salud se prendía y apagaba según cuál contestara). Lo borra el siguiente paso que sale bien.
 */
export async function anotarErrorCopia(db: D1Database, error: unknown, ahora = new Date()) {
  const fallo: FalloCopia = { cuando: ahora.toISOString(), motivo: String(error).slice(0, 300) };
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, '{}')").bind(CLAVE_COPIA),
    db
      .prepare(
        `UPDATE config SET
           valor = json_set(CASE WHEN json_valid(valor) THEN valor ELSE '{}' END, '$.error', json(?2)),
           actualizado_en = datetime('now')
         WHERE clave = ?1`,
      )
      .bind(CLAVE_COPIA, JSON.stringify(fallo)),
  ]);
}

/** Para la salud: el último fallo de la copia, si fue hace menos de una hora (si no, null). */
export async function falloRecienteDeCopia(
  db: D1Database,
  ahora = new Date(),
): Promise<FalloCopia | null> {
  const { estado } = await leerEstados(db);
  const e = estado.error;
  return e && reciente(e.cuando, MINUTOS_FALLO_VIGENTE / 60, ahora) ? e : null;
}

/** Lo que se muestra en Configuración: la última copia completa, la que va en curso y el interruptor. */
export async function resumenCopia(
  db: D1Database,
  almacen: R2Bucket | undefined,
  ahora = new Date(),
) {
  const [{ estado }, interruptor] = await Promise.all([
    leerEstados(db),
    db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_COPIA_RELOJ)
      .first<{ valor: string }>(),
  ]);
  const ultima = almacen ? await ultimaCopiaCompleta(almacen) : null;
  // Una copia abandonada (más de seis horas) no se muestra como «en curso».
  const a = avanceReciente(estado.avance, ahora) ? estado.avance : undefined;
  return {
    porReloj: interruptor?.valor !== '0',
    horaUtc: HORA_COPIA_UTC,
    horasMaximas: HORAS_MAXIMAS_ENTRE_COPIAS,
    estado: almacen ? estadoCopia(ultima, ahora) : ('pendiente' as const),
    ultima,
    enCurso: a
      ? { dia: a.dia, empezada: a.empezada, origen: a.origen, tablas: a.tablas, filas: a.filas }
      : null,
  };
}

// ---------------------------------------------------------------------------------------------
// El turno (un solo copiador a la vez)

/**
 * Toma el turno de copiar, en una sola sentencia: si nadie lo tiene (o venció) y si no hay una vuelta
 * (restauración) a medias. La vuelta, al empezar, mira lo mismo al revés: nunca corren las dos.
 */
async function tomarTurno(db: D1Database, dueno: string, hasta: string, ahora: Date) {
  const [, tomar] = await db.batch([
    db.prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, '{}')").bind(CLAVE_COPIA),
    db
      .prepare(
        `UPDATE config SET
           valor = json_set(CASE WHEN json_valid(valor) THEN valor ELSE '{}' END, '$.dueno', ?2, '$.hasta', ?3),
           actualizado_en = datetime('now')
         WHERE clave = ?1 AND (CASE WHEN json_valid(valor)
           THEN coalesce(json_extract(valor, '$.hasta') < ?4, 1) OR json_extract(valor, '$.dueno') = ?2
           ELSE 1 END)
           AND NOT EXISTS (SELECT 1 FROM config v WHERE v.clave = ?5)`,
      )
      .bind(CLAVE_COPIA, dueno, hasta, ahora.toISOString(), CLAVE_VUELTA),
  ]);
  return Number(tomar?.meta?.changes ?? 0) === 1;
}

/** Guarda el estado solo si el turno sigue siendo de este copiador. */
async function guardarEstado(db: D1Database, dueno: string, estado: EstadoCopia) {
  const r = await db
    .prepare(
      `UPDATE config SET valor = ?2, actualizado_en = datetime('now')
       WHERE clave = ?1 AND json_valid(valor) AND json_extract(valor, '$.dueno') = ?3`,
    )
    .bind(CLAVE_COPIA, JSON.stringify(estado), dueno)
    .run();
  if (Number(r.meta?.changes ?? 0) !== 1) throw new Error('copia: se perdió el turno');
}

async function soltarTurno(db: D1Database, dueno: string) {
  await db
    .prepare(
      `UPDATE config SET valor = json_remove(valor, '$.dueno', '$.hasta'), actualizado_en = datetime('now')
       WHERE clave = ?1 AND json_valid(valor) AND json_extract(valor, '$.dueno') = ?2`,
    )
    .bind(CLAVE_COPIA, dueno)
    .run();
}

// ---------------------------------------------------------------------------------------------
// Copiar

type Tabla = { nombre: string; sinRowid: boolean };

/** Las tablas de la base que la copia conoce: fuera las internas de SQLite y de D1. */
async function tablasDeLaBase(db: D1Database) {
  const { results } = await db
    .prepare(
      "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
    )
    .all<{ name: string; sql: string | null }>();
  return results.filter((t) => NOMBRE_TABLA.test(t.name));
}

async function listarTablas(db: D1Database): Promise<Tabla[]> {
  return (await tablasDeLaBase(db))
    .filter((t) => !NO_SE_RESPALDAN.has(t.name))
    .map((t) => ({ nombre: t.name, sinRowid: /WITHOUT\s+ROWID/i.test(t.sql ?? '') }));
}

/**
 * Las tablas que vacía la vuelta: todas las que la copia conoce, también las que no se copian (las
 * sesiones: al restaurar, todos vuelven a entrar) y las creadas después de la copia (la base queda
 * como estaba a la hora de la copia).
 */
export async function tablasQueVaciaLaVuelta(db: D1Database): Promise<string[]> {
  return (await tablasDeLaBase(db)).map((t) => t.name);
}

/** Las columnas de la llave primaria de una tabla sin rowid, en orden (se pagina por ellas). */
async function columnasDeLaLlave(db: D1Database, tabla: string): Promise<string[]> {
  // El nombre de la tabla ya pasó por NOMBRE_TABLA: solo letras y guion bajo.
  const { results } = await db
    .prepare(`SELECT name FROM pragma_table_info('${tabla}') WHERE pk > 0 ORDER BY pk`)
    .all<{ name: string }>();
  return results.map((c) => c.name);
}

const claveParte = (dia: string, tabla: string, parte: number) =>
  `respaldos/${dia}/${tabla}${parte > 1 ? `.p${parte}` : ''}.json`;

async function escribirMarca(almacen: R2Bucket, dia: string, marca: Marca) {
  await almacen.put(`respaldos/${dia}/${MARCA_COPIA}`, JSON.stringify(marca), JSON_META);
}

/** Todas las claves de una carpeta del almacén (por páginas). */
async function clavesDe(almacen: R2Bucket, prefijo: string): Promise<string[]> {
  const claves: string[] = [];
  let cursor: string | undefined;
  do {
    const lista = await almacen.list({ prefix: prefijo, cursor });
    claves.push(...lista.objects.map((o) => o.key));
    cursor = lista.truncated ? lista.cursor : undefined;
  } while (cursor);
  return claves;
}

async function borrar(almacen: R2Bucket, claves: string[]) {
  for (let i = 0; i < claves.length; i += 1000) await almacen.delete(claves.slice(i, i + 1000));
}

const esMarca = (k: string) => k.endsWith(`/${MARCA_COPIA}`);

/**
 * Borra una carpeta de copia entera: primero los archivos y la marca al final, para que una carpeta a
 * medio borrar nunca parezca una copia de antes (sin marca) completa.
 */
async function borrarCarpeta(almacen: R2Bucket, carpeta: string) {
  const claves = await clavesDe(almacen, `respaldos/${carpeta}/`);
  await borrar(
    almacen,
    claves.filter((k) => !esMarca(k)),
  );
  await borrar(almacen, claves.filter(esMarca));
}

async function hayArchivos(almacen: R2Bucket, prefijo: string) {
  return (await almacen.list({ prefix: prefijo, limit: 1 })).objects.length > 0;
}

async function enParalelo(trabajos: (() => Promise<unknown>)[], aLaVez: number) {
  let i = 0;
  const uno = async () => {
    while (i < trabajos.length) {
      const t = trabajos[i++];
      if (t) await t();
    }
  };
  await Promise.all(Array.from({ length: Math.min(aLaVez, trabajos.length) }, uno));
}

const leidasDe = (r: D1Result<unknown>, filas: number) => {
  const n = Number((r.meta as { rows_read?: number } | undefined)?.rows_read);
  return Number.isFinite(n) ? n : filas;
};

type Paso = { avance: Avance; leidas: number; terminada: boolean };

/** Un paso: un grupo de tablas chicas en una sola llamada, o una parte de una tabla grande. */
async function unPaso(
  db: D1Database,
  almacen: R2Bucket,
  a: Avance,
  tablas: Tabla[],
  o: Required<Omit<OpcionesCopia, 'ahora'>>,
): Promise<Paso> {
  const i = tablas.findIndex((t) => t.nombre >= a.siguiente);
  const t = i >= 0 ? tablas.at(i) : undefined;
  if (!t) return { avance: a, leidas: 0, terminada: true };

  if (a.enPartes && a.siguiente === t.nombre) {
    let r: D1Result<Record<string, unknown>>;
    let filas: Record<string, unknown>[];
    let sigue: Pick<Avance, 'desde' | 'desdeLlave'>;
    if (t.sinRowid) {
      // Sin rowid se pagina por la llave primaria (en estas tablas sus columnas nunca son nulas).
      const llave = await columnasDeLaLlave(db, t.nombre);
      if (!llave.length) throw new Error(`copia: ${t.nombre} no tiene llave primaria`);
      const cols = llave.map((c) => `"${c}"`).join(', ');
      const desde = a.desdeLlave?.length === llave.length ? a.desdeLlave : undefined;
      const donde = desde ? `WHERE (${cols}) > (${llave.map(() => '?').join(', ')}) ` : '';
      r = await db
        .prepare(`SELECT * FROM "${t.nombre}" ${donde}ORDER BY ${cols} LIMIT ?`)
        .bind(...(desde ?? []), o.filasPorParte)
        .all<Record<string, unknown>>();
      filas = r.results;
      const ultima = filas.at(-1);
      const deLaUltima = ultima ? new Map(Object.entries(ultima)) : undefined;
      sigue = { desde: 0, desdeLlave: deLaUltima ? llave.map((c) => deLaUltima.get(c)) : desde };
    } else {
      r = await db
        .prepare(
          `SELECT rowid AS "${COLUMNA_FILA}", * FROM "${t.nombre}" WHERE rowid > ? ORDER BY rowid LIMIT ?`,
        )
        .bind(a.desde, o.filasPorParte)
        .all<Record<string, unknown>>();
      filas = r.results.map(sinColumnaFila);
      sigue = {
        desde: r.results.length ? rowidDe(r.results.at(-1)) : a.desde,
        desdeLlave: undefined,
      };
    }
    const escribe = filas.length > 0 || a.parte === 1;
    if (escribe)
      await almacen.put(
        claveParte(a.dia, t.nombre, a.parte),
        JSON.stringify(filasSinOrigenCierre(t.nombre, filas)),
        JSON_META,
      );
    const leidas = leidasDe(r, filas.length);
    if (filas.length < o.filasPorParte) {
      const siguiente = tablas[i + 1]?.nombre ?? '￿';
      return {
        avance: {
          ...a,
          siguiente,
          enPartes: false,
          desde: 0,
          desdeLlave: undefined,
          parte: 1,
          partes: Object.fromEntries([
            ...Object.entries(a.partes),
            [t.nombre, escribe ? a.parte : a.parte - 1],
          ]),
          tablas: a.tablas + 1,
          filas: a.filas + filas.length,
        },
        leidas,
        terminada: false,
      };
    }
    return {
      avance: { ...a, ...sigue, parte: a.parte + 1, filas: a.filas + filas.length },
      leidas,
      terminada: false,
    };
  }

  // Un grupo de tablas, en orden, en una sola llamada. Cada una trae una fila de más para saber si
  // es grande: la primera grande corta el grupo y va por partes en el paso siguiente.
  const grupo = tablas.slice(i, i + o.tablasPorTanda);
  const resultados = await db.batch<Record<string, unknown>>(
    grupo.map((g) =>
      g.sinRowid
        ? // Sin orden: si trae 200 o menos, son todas; si trae una de más, va por partes por su llave.
          db.prepare(`SELECT * FROM "${g.nombre}" LIMIT ${o.filasTablaChica + 1}`)
        : db.prepare(
            `SELECT rowid AS "${COLUMNA_FILA}", * FROM "${g.nombre}" ORDER BY rowid LIMIT ${o.filasTablaChica + 1}`,
          ),
    ),
  );
  let leidas = 0;
  const listas: { tabla: string; filas: Record<string, unknown>[] }[] = [];
  let grande: string | null = null;
  for (const [k, g] of grupo.entries()) {
    const r = resultados.at(k);
    const crudas = r?.results ?? [];
    leidas += r ? leidasDe(r, crudas.length) : 0;
    if (crudas.length > o.filasTablaChica) {
      grande = g.nombre;
      break;
    }
    listas.push({ tabla: g.nombre, filas: g.sinRowid ? crudas : crudas.map(sinColumnaFila) });
  }
  await enParalelo(
    listas.map(
      ({ tabla, filas }) =>
        () =>
          almacen.put(
            claveParte(a.dia, tabla, 1),
            JSON.stringify(filasSinOrigenCierre(tabla, filas)),
            JSON_META,
          ),
    ),
    SUBIDAS_A_LA_VEZ,
  );
  const siguiente = grande ?? tablas[i + listas.length]?.nombre ?? '￿';
  return {
    avance: {
      ...a,
      siguiente,
      enPartes: grande !== null,
      desde: 0,
      desdeLlave: undefined,
      parte: 1,
      tablas: a.tablas + listas.length,
      filas: a.filas + listas.reduce((s, l) => s + l.filas.length, 0),
    },
    leidas,
    terminada: false,
  };
}

/** Al terminar: fuera las partes que sobran de un intento cortado, la marca «completa» y lo viejo. */
async function terminar(almacen: R2Bucket, a: Avance, ahora: Date): Promise<CopiaHecha> {
  const sobran = (await clavesDe(almacen, `respaldos/${a.dia}/`)).filter((k) => {
    const m = /\/([a-z_]+)\.p(\d+)\.json$/.exec(k);
    if (!m) return false;
    const tope = new Map(Object.entries(a.partes)).get(m[1] ?? '') ?? 1;
    return Number(m[2]) > tope;
  });
  await borrar(almacen, sobran);
  const hecha: CopiaHecha = {
    dia: a.dia,
    empezada: a.empezada,
    terminada: ahora.toISOString(),
    tablas: a.tablas,
    filas: a.filas,
    origen: a.origen,
  };
  const partes = Object.values(a.partes);
  await escribirMarca(almacen, a.dia, {
    estado: 'completa',
    empezada: hecha.empezada,
    terminada: hecha.terminada,
    tablas: a.tablas,
    filas: a.filas,
    // Una por tabla chica y una por cada parte de las grandes: la vuelta lo compara antes de vaciar.
    archivos: a.tablas - partes.length + partes.reduce((s, n) => s + n, 0),
    origen: a.origen,
  });
  // Se borra lo más viejo que 30 días y las copias que quedaron a medias hace más de seis horas.
  const limite = new Date(ahora.getTime() - DIAS_QUE_SE_GUARDAN * 86_400_000)
    .toISOString()
    .slice(0, 10);
  for (const carpeta of await diasConCopia(almacen)) {
    if (carpeta === a.dia) continue;
    if (carpeta.slice(0, 10) < limite) {
      await borrarCarpeta(almacen, carpeta);
      continue;
    }
    const marca = await leerMarca(almacen, carpeta);
    if (
      marca !== null &&
      marca !== 'rota' &&
      marca.estado === 'en_curso' &&
      !reciente(marca.empezada, HORAS_PARA_ABANDONAR, ahora)
    )
      await borrarCarpeta(almacen, carpeta);
  }
  return hecha;
}

async function avanceVigente(almacen: R2Bucket, a: Avance | undefined, ahora: Date) {
  if (!a?.dia || !a.empezada) return false;
  if (ahora.getTime() - Date.parse(a.empezada) > HORAS_PARA_ABANDONAR * 3_600_000) return false;
  // La carpeta tiene que seguir siendo de ESTA copia (una base restaurada trae un estado viejo).
  const marca = await leerMarca(almacen, a.dia);
  return (
    marca !== null &&
    marca !== 'rota' &&
    marca.estado === 'en_curso' &&
    marca.empezada === a.empezada
  );
}

export type ModoCopia = 'reloj' | 'si_hace_falta' | 'nueva';
export type ResultadoCopia =
  | { saltada: 'apagada' | 'sin_primera_copia' | 'hecha' | 'hora_pico' | 'restaurando' }
  | { ocupada: true }
  | { terminada: CopiaHecha }
  | { avanza: { dia: string; tablas: number; filas: number } };

/** De dos copias completas, la que empezó más tarde (a igual hora, la primera). */
function masNueva(a: CopiaHecha | null, b: CopiaHecha | null): CopiaHecha | null {
  if (!a || !b) return a ?? b;
  return Date.parse(b.empezada) > Date.parse(a.empezada) ? b : a;
}

/**
 * La carpeta de una copia nueva. NUNCA una que tenga una copia buena (completa, de antes o con la
 * marca ilegible): la del día si está libre o tiene una copia a medias (se rehace); si no, la del día
 * con la hora de inicio. Así una copia a pedido no borra la del día antes de tener la suya.
 */
async function carpetaLibre(almacen: R2Bucket, cuando: Date): Promise<string> {
  const iso = cuando.toISOString();
  const dia = iso.slice(0, 10);
  for (const carpeta of [dia, `${dia}-${iso.slice(11, 19).replaceAll(':', '')}`]) {
    const marca = await leerMarca(almacen, carpeta);
    if (marca === 'rota' || marca?.estado === 'completa') continue;
    if (marca === null && (await hayArchivos(almacen, `respaldos/${carpeta}/`))) continue;
    return carpeta;
  }
  throw new Error('copia: no hay una carpeta libre para la copia nueva');
}

/**
 * Avanza la copia con un presupuesto de tiempo y de filas. `reloj` y `si_hace_falta` siguen la que
 * va en curso o empiezan una si hace falta (el reloj nunca empieza la primera de un almacén vacío);
 * `nueva` empieza una aunque hoy ya haya otra (en su propia carpeta: la de hoy no se toca). Ninguna
 * corre mientras se restaura la base (C-VUELTA-POR-PARTES).
 */
export async function avanzarCopia(
  db: D1Database,
  almacen: R2Bucket,
  modo: ModoCopia,
  limites: Limites,
  opciones: OpcionesCopia = {},
): Promise<ResultadoCopia> {
  const ahora = opciones.ahora ?? (() => new Date());
  const o = {
    tablasPorTanda: opciones.tablasPorTanda ?? TABLAS_POR_TANDA,
    filasTablaChica: opciones.filasTablaChica ?? FILAS_TABLA_CHICA,
    filasPorParte: opciones.filasPorParte ?? FILAS_POR_PARTE,
  };
  const inicio = Date.now();
  const tope = inicio + limites.ms;

  // El reloj nunca EMPIEZA una copia en hora pico de Venezuela (C-RELOJ-HORA-PICO): a su hora (las
  // 08:00 UTC) no lo es con la ventana de siempre; si por algo se atrasó, espera a que pase (GitHub sí
  // la hace, como antes). Mientras la hora pico cubra todo el día (emergencia del 16 dic), el reloj no
  // la empieza nunca y la copia del día la sigue haciendo GitHub.
  const enHoraPico = () => modo === 'reloj' && esHoraPico(ahora().toISOString().slice(0, 16));
  // La última copia completa: la que dice la base y, si con esa tocaría copiar, también el almacén
  // (una base restaurada o una copia de otro camino pueden dejar la de la base atrasada).
  const ultimaDe = async (e: EstadoCopia) => {
    const deLaBase = e.ultima ?? null;
    return copiaPendiente(deLaBase, ahora())
      ? masNueva(deLaBase, await ultimaCopiaCompleta(almacen))
      : deLaBase;
  };

  // Primero sin escribir nada: casi todos los minutos no hay nada que hacer.
  const previo = await leerEstados(db);
  if (previo.vuelta) return { saltada: 'restaurando' };
  if (modo !== 'nueva' && !avanceReciente(previo.estado.avance, ahora())) {
    const ultima = await ultimaDe(previo.estado);
    if (modo === 'reloj' && !ultima) return { saltada: 'sin_primera_copia' };
    if (!copiaPendiente(ultima, ahora())) {
      // Nada que copiar. Sin escribir, salvo que haya que limpiar un avance viejo o un fallo.
      if (!previo.estado.avance && !previo.estado.error) return { saltada: 'hecha' };
    } else if (enHoraPico()) return { saltada: 'hora_pico' };
  }

  const dueno = crypto.randomUUID();
  const hasta = new Date(tope + 60_000).toISOString();
  if (!(await tomarTurno(db, dueno, hasta, ahora()))) return { ocupada: true };
  try {
    // Con el turno, se vuelve a mirar: otro copiador pudo terminar mientras tanto.
    const { estado } = await leerEstados(db);
    let avance =
      modo !== 'nueva' && (await avanceVigente(almacen, estado.avance, ahora()))
        ? estado.avance
        : undefined;
    if (!avance) {
      if (modo !== 'nueva') {
        const ultima = await ultimaDe(estado);
        if (modo === 'reloj' && !ultima) return { saltada: 'sin_primera_copia' };
        if (!copiaPendiente(ultima, ahora())) {
          // Nada que copiar: la base queda al día (la última de verdad, sin avance viejo ni fallo).
          if (ultima !== (estado.ultima ?? null) || estado.avance || estado.error)
            await guardarEstado(db, dueno, { ultima: ultima ?? undefined, dueno, hasta });
          return { saltada: 'hecha' };
        }
        if (enHoraPico()) return { saltada: 'hora_pico' };
      }
      const cuando = ahora();
      const carpeta = await carpetaLibre(almacen, cuando);
      // La carpeta no tiene una copia buena: se vacía lo que dejó una a medias. Su marca no se borra
      // aparte: la de esta copia la reemplaza.
      await borrar(
        almacen,
        (await clavesDe(almacen, `respaldos/${carpeta}/`)).filter((k) => !esMarca(k)),
      );
      avance = {
        dia: carpeta,
        empezada: cuando.toISOString(),
        origen: modo === 'reloj' ? 'reloj' : modo === 'nueva' ? 'a_pedido' : 'github',
        siguiente: '',
        enPartes: false,
        desde: 0,
        parte: 1,
        partes: {},
        tablas: 0,
        filas: 0,
      };
      await escribirMarca(almacen, carpeta, {
        estado: 'en_curso',
        empezada: avance.empezada,
        origen: avance.origen,
      });
      await guardarEstado(db, dueno, { ultima: estado.ultima, avance, dueno, hasta });
    }

    const tablas = await listarTablas(db);
    let leidas = 0;
    while (Date.now() < tope && leidas < limites.filas) {
      const paso: Paso = await unPaso(db, almacen, avance, tablas, o);
      leidas += paso.leidas;
      avance = paso.avance;
      if (paso.terminada) {
        const hecha = await terminar(almacen, avance, ahora());
        await guardarEstado(db, dueno, { ultima: hecha, dueno, hasta });
        return { terminada: hecha };
      }
      // Cada paso bueno reescribe el estado entero: un fallo anotado antes se borra solo.
      await guardarEstado(db, dueno, { ultima: estado.ultima, avance, dueno, hasta });
    }
    return { avanza: { dia: avance.dia, tablas: avance.tablas, filas: avance.filas } };
  } finally {
    await soltarTurno(db, dueno);
  }
}

/**
 * La tarea del reloj de cada minuto (fondo): sigue la copia en curso o la empieza a su hora. Solo en
 * producción: las vistas previas comparten un mismo almacén (una copia de una borraría la de otra) y
 * el sitio de pruebas tiene su reloj en pausa; ahí la copia la sigue pidiendo GitHub, como antes.
 */
export async function copiaDelReloj(
  env: Env,
  db: D1Database,
  opciones: OpcionesCopia & { presupuesto?: Limites } = {},
) {
  const entorno = (env as Env & { ENTORNO_RELOJ?: string | null }).ENTORNO_RELOJ;
  if (entorno !== 'produccion') return { saltada: 'fuera_de_produccion' as const };
  const almacen = almacenDeCopias(env);
  if (!almacen) return { saltada: 'sin_almacen' as const };
  const interruptor = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_COPIA_RELOJ)
    .first<{ valor: string }>();
  if (interruptor?.valor === '0') return { saltada: 'apagada' as const };
  return avanzarCopia(
    db,
    almacen,
    'reloj',
    opciones.presupuesto ?? PRESUPUESTO_VUELTA_COPIA,
    opciones,
  );
}
