import {
  CLAVE_COPIA,
  CLAVE_VUELTA,
  HORAS_VUELTA_VIGENTE,
  MARCA_COPIA,
  type MarcaVuelta,
  NO_SE_RESPALDAN,
  tablasQueVaciaLaVuelta,
} from './copiaBase';
import { ErrorDatos } from './validar';

/**
 * C-VUELTA-POR-PARTES (16 dic 2026, fase cero F0-9) — todos los países · servidor.
 *
 * La vuelta de una copia (restaurar), por partes. Medida en una vista previa con volumen (filas
 * inventadas), la vuelta de un solo lote se cortaba por el límite de recursos del worker: bajaba todas
 * las filas a la memoria y las mandaba en una sola transacción. Ahora va por pasos, y quien la pide llama
 * otra vez mientras la respuesta diga «enCurso»:
 *  1. El primero revisa la copia (marca «completa» y TODOS sus archivos; si no, no toca nada), arma el
 *     plan (un trozo por archivo, en orden) y lo guarda en el almacén (`vueltas/plan.json`, uno solo
 *     por base). Después, en una sola transacción: quita los disparadores, vacía TODAS las tablas
 *     (también las sesiones, que no se copian, y las que nacieron después de la copia) y deja en
 *     `config` la marca de la vuelta (`respaldo_vuelta`). Si un copiador tiene el turno, no empieza.
 *  2. Cada llamada carga trozos hasta su tope de filas y de tiempo, en lotes acotados. Cada lote es una
 *     transacción con las llaves foráneas diferidas y soltadas al final (D1 no deja apagarlas, y las
 *     filas de un hijo pueden llegar antes que las de su padre). El avance vive en la marca de la base,
 *     en la misma transacción que las filas: si dos llamadas van a la vez, la segunda se revierte, y si
 *     el plan del almacén se queda atrás, la base manda.
 *  3. La última vuelve a crear los disparadores, suelta lo que la copia traía de su propio turno y
 *     cuenta las llaves rotas: una copia hecha por partes puede traer un hijo sin su padre (no es una
 *     foto de un solo instante), y eso se dice, no se esconde.
 * Mientras la marca de la vuelta está (y no terminó), ninguna copia corre. Si una llamada falla a
 * mitad, se arregla la causa y se vuelve a pedir desde cero (`desdeCero`): el primer paso vacía otra
 * vez y nunca pierde los disparadores que ya se habían quitado (el plan es uno solo por base).
 */

/** `tabla.json` es la parte 1; `tabla.p2.json`, la 2; la marca `_copia.json` no es una tabla. */
const ARCHIVO_TABLA = /^([a-z][a-z_]*)\.json$/;
const ARCHIVO_PARTE = /^([a-z][a-z_]*)\.p([0-9]+)\.json$/;
export function tablaYParte(archivo: string): { tabla: string; parte: number } | null {
  const entera = ARCHIVO_TABLA.exec(archivo);
  if (entera?.[1]) return { tabla: entera[1], parte: 1 };
  const parte = ARCHIVO_PARTE.exec(archivo);
  return parte?.[1] ? { tabla: parte[1], parte: Number(parte[2]) } : null;
}

type Trozo = { tabla: string; clave: string; bytes: number; columnas: string[] };
type Disparador = { name: string; sql: string };

export type PlanVuelta = {
  dia: string;
  empezada: string;
  estado: 'cargando' | 'terminada';
  /** Las tablas de la copia ya se vaciaron (y se quitaron los disparadores). */
  vaciadas: boolean;
  trozos: Trozo[];
  hechos: number;
  disparadores: Disparador[];
  tablas: number;
  filas: number;
  terminada?: string;
  llavesRotas?: number;
};

export type LimitesVuelta = {
  /** Filas que carga una llamada como mucho; después responde «enCurso» y se pide otra. */
  filasPorLlamada: number;
  /** Filas de un lote (una transacción); un archivo más grande va solo en su lote. */
  filasPorLote: number;
  /** Pasado este tiempo, la llamada no empieza un lote nuevo. */
  ms: number;
};

export const LIMITES_VUELTA: LimitesVuelta = {
  filasPorLlamada: 40_000,
  filasPorLote: 10_000,
  ms: 15_000,
};

export type PasoVuelta =
  | { enCurso: true; hechos: number; de: number; tablas: number; filas: number }
  | { terminada: true; tablas: number; filas: number; llavesRotas: number };

/** Archivos chicos que se bajan a la vez (mientras sumen menos de BYTES_A_LA_VEZ). */
const BAJADAS_A_LA_VEZ = 6;
const BYTES_A_LA_VEZ = 2_000_000;
/** El plan de la vuelta: uno solo por base, para no perder nunca los disparadores ya quitados. */
const CLAVE_PLAN = 'vueltas/plan.json';

async function leerPlan(almacen: R2Bucket): Promise<PlanVuelta | null> {
  const obj = await almacen.get(CLAVE_PLAN);
  if (!obj) return null;
  try {
    return JSON.parse(await new Response(obj.body).text()) as PlanVuelta;
  } catch (e) {
    // Nunca en silencio: ahí están los disparadores que una vuelta cortada quitó de la base.
    console.error('vuelta: el plan guardado no se puede leer', e);
    throw new ErrorDatos(
      'El plan de la vuelta anterior no se puede leer (vueltas/plan.json): revísalo antes de restaurar.',
      'dia',
      409,
    );
  }
}

async function guardarPlan(almacen: R2Bucket, plan: PlanVuelta) {
  await almacen.put(CLAVE_PLAN, JSON.stringify(plan), {
    httpMetadata: { contentType: 'application/json' },
  });
}

/** La marca de la vuelta en la base (su avance de verdad). Ilegible = error, nunca «no hay». */
async function leerMarcaVuelta(db: D1Database): Promise<MarcaVuelta | null> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_VUELTA)
    .first<{ valor: string }>();
  if (!f?.valor) return null;
  try {
    return JSON.parse(f.valor) as MarcaVuelta;
  } catch (e) {
    console.error('vuelta: la marca de la base no se puede leer', e);
    throw new ErrorDatos('La marca de la vuelta en la base no se puede leer.', 'dia', 409);
  }
}

/**
 * Una sentencia que no hace nada si la condición se cumple y, si no, falla (una fila con `valor`
 * nulo): revierte el lote entero. No depende de cómo SQLite evalúe las funciones constantes.
 */
const aserto = (db: D1Database, condicion: string, ...valores: unknown[]) =>
  db
    .prepare(
      `INSERT INTO config (clave, valor) SELECT 'aserto_de_la_vuelta', NULL WHERE NOT (${condicion})`,
    )
    .bind(...valores);

const ES_ESTA_VUELTA = `EXISTS (SELECT 1 FROM config WHERE clave = ?1 AND json_valid(valor)
  AND json_extract(valor, '$.plan') = ?2 AND json_extract(valor, '$.hechos') = ?3)`;

/** Arma el plan: revisa la copia entera, lista los archivos y toma las columnas y disparadores de hoy. */
async function armarPlan(
  db: D1Database,
  almacen: R2Bucket,
  dia: string,
  ahora: Date,
  disparadoresQuitados: Disparador[],
): Promise<PlanVuelta> {
  // Una copia a medias (en curso o cortada) o incompleta nunca se restaura: dejaría la base mezclada.
  const objMarca = await almacen.get(`respaldos/${dia}/${MARCA_COPIA}`);
  type MarcaDeLaCopia = { estado?: string; archivos?: number };
  let marca: MarcaDeLaCopia | null = null;
  if (objMarca) {
    try {
      marca = JSON.parse(await new Response(objMarca.body).text()) as MarcaDeLaCopia;
    } catch (e) {
      console.error('vuelta: la marca de la copia no se puede leer', dia, e);
      throw new ErrorDatos('La marca de esa copia no se puede leer: no se restaura.', 'dia', 409);
    }
    if (marca?.estado !== 'completa')
      throw new ErrorDatos('Esa copia no está completa.', 'dia', 409);
  }
  const porTabla = new Map<string, { parte: number; clave: string; bytes: number }[]>();
  let archivos = 0;
  let cursor: string | undefined;
  do {
    const lista = await almacen.list({ prefix: `respaldos/${dia}/`, cursor });
    for (const o of lista.objects) {
      const tp = tablaYParte(o.key.split('/')[2] ?? '');
      if (!tp || NO_SE_RESPALDAN.has(tp.tabla)) continue;
      archivos++;
      const deLaTabla = porTabla.get(tp.tabla) ?? [];
      deLaTabla.push({ parte: tp.parte, clave: o.key, bytes: o.size });
      porTabla.set(tp.tabla, deLaTabla);
    }
    cursor = lista.truncated ? lista.cursor : undefined;
  } while (cursor);
  if (!archivos) throw new ErrorDatos('No hay ninguna copia con ese nombre.', 'dia', 404);
  // La marca dice cuántos archivos dejó la copia: si falta uno (o sobra), no se vacía nada.
  if (typeof marca?.archivos === 'number' && marca.archivos !== archivos)
    throw new ErrorDatos(
      `Esa copia no cuadra: tiene ${archivos} archivos y su marca dice ${marca.archivos}.`,
      'dia',
      409,
    );

  const { results: hay } = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all<{ name: string }>();
  const existentes = new Set(hay.map((t) => t.name));
  const tablas = [...porTabla.keys()].filter((t) => existentes.has(t)).sort();
  // Las columnas de hoy, en una sola consulta: una columna que ya no existe no se intenta cargar.
  // (El nombre de la tabla ya pasó por ARCHIVO_TABLA o ARCHIVO_PARTE: solo letras y guion bajo.)
  const columnas = tablas.length
    ? await db.batch<{ name: string }>(
        tablas.map((t) => db.prepare(`SELECT name FROM pragma_table_info('${t}')`)),
      )
    : [];
  const trozos = tablas.flatMap((tabla, i) => {
    const deHoy = (columnas.at(i)?.results ?? []).map((c) => c.name);
    return (porTabla.get(tabla) ?? [])
      .sort((a, b) => a.parte - b.parte)
      .map((p) => ({ tabla, clave: p.clave, bytes: p.bytes, columnas: deHoy }));
  });
  const { results: deHoy } = await db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL")
    .all<Disparador>();
  // Los que quitó una vuelta anterior que no terminó también vuelven al final.
  const disparadores = [...deHoy];
  for (const d of disparadoresQuitados)
    if (!disparadores.some((x) => x.name === d.name)) disparadores.push(d);
  return {
    dia,
    empezada: ahora.toISOString(),
    estado: 'cargando',
    vaciadas: false,
    trozos,
    hechos: 0,
    disparadores,
    tablas: tablas.length,
    filas: 0,
  };
}

/**
 * Quita los disparadores, vacía TODAS las tablas y deja la marca de la vuelta, en una sola
 * transacción. Nunca con un copiador en su turno: la copia mezclaría la base a medio restaurar.
 */
async function vaciar(db: D1Database, plan: PlanVuelta, ahora: Date) {
  const tablas = await tablasQueVaciaLaVuelta(db);
  const marca: MarcaVuelta = { plan: plan.empezada, dia: plan.dia, hechos: 0, filas: 0 };
  try {
    // Las llaves se sueltan al final: las filas vuelven en los pasos siguientes; al terminar se
    // cuentan las que de verdad quedaron rotas.
    await db.batch([
      db.prepare('PRAGMA defer_foreign_keys = ON'),
      aserto(
        db,
        `NOT EXISTS (SELECT 1 FROM config WHERE clave = ?1 AND json_valid(valor)
           AND coalesce(json_extract(valor, '$.hasta') > ?2, 0))`,
        CLAVE_COPIA,
        ahora.toISOString(),
      ),
      ...plan.disparadores.map((d) => db.prepare(`DROP TRIGGER IF EXISTS "${d.name}"`)),
      ...tablas.map((t) => db.prepare(`DELETE FROM "${t}"`)),
      db
        .prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
        .bind(CLAVE_VUELTA, JSON.stringify(marca)),
      db.prepare('PRAGMA defer_foreign_keys = OFF'),
    ]);
  } catch (e) {
    const copia = await db
      .prepare(
        "SELECT json_extract(valor, '$.hasta') AS hasta FROM config WHERE clave = ? AND json_valid(valor)",
      )
      .bind(CLAVE_COPIA)
      .first<{ hasta: string | null }>();
    if (copia?.hasta && copia.hasta > ahora.toISOString())
      throw new ErrorDatos(
        'Hay una copia de la base en curso: la restauración espera a que termine. Pídela otra vez en unos minutos.',
        'dia',
        409,
      );
    throw e;
  }
}

/** Los próximos trozos que se bajan a la vez: varios si son chicos, uno solo si es grande. */
function siguientes(plan: PlanVuelta, desde: number): Trozo[] {
  const lista: Trozo[] = [];
  let bytes = 0;
  for (const t of plan.trozos.slice(desde, desde + BAJADAS_A_LA_VEZ)) {
    if (lista.length && bytes + t.bytes > BYTES_A_LA_VEZ) break;
    lista.push(t);
    bytes += t.bytes;
  }
  return lista;
}

async function bajar(almacen: R2Bucket, t: Trozo): Promise<Record<string, unknown>[]> {
  const obj = await almacen.get(t.clave);
  // Una parte que falta frena la vuelta: se avisa y se vuelve a pedir desde cero con otra copia.
  if (!obj) throw new Error(`respaldo: falta ${t.clave}`);
  // `body` es un stream tanto en R2 real como en el almacén de pruebas.
  return JSON.parse(await new Response(obj.body).text()) as Record<string, unknown>[];
}

/** Las filas de un trozo en INSERT de varias filas, sin pasar de 100 valores por consulta (D1). */
function inserciones(
  db: D1Database,
  t: Trozo,
  todas: Record<string, unknown>[],
): D1PreparedStatement[] {
  // La marca de la vuelta es de ESTA vuelta: si la copia trajera una, no se carga.
  const filas =
    t.tabla === 'config'
      ? todas.filter((f) => new Map(Object.entries(f)).get('clave') !== CLAVE_VUELTA)
      : todas;
  const primera = filas.at(0);
  if (!primera) return [];
  const deHoy = new Set(t.columnas);
  const columnas = Object.keys(primera).filter(
    (k) => /^[a-z_0-9]+$/.test(k) && (!deHoy.size || deHoy.has(k)),
  );
  if (!columnas.length) return [];
  const porSentencia = Math.max(1, Math.floor(100 / columnas.length));
  const marcas = `(${columnas.map(() => '?').join(',')})`;
  const cabeza = `INSERT INTO "${t.tabla}" (${columnas.map((k) => `"${k}"`).join(',')}) VALUES `;
  const lista: D1PreparedStatement[] = [];
  for (let i = 0; i < filas.length; i += porSentencia) {
    const tanda = filas.slice(i, i + porSentencia);
    const valores: unknown[] = [];
    for (const f of tanda) {
      const v = new Map(Object.entries(f));
      for (const k of columnas) valores.push(v.get(k) ?? null);
    }
    lista.push(db.prepare(cabeza + tanda.map(() => marcas).join(',')).bind(...valores));
  }
  return lista;
}

/** Cierra la vuelta: cuenta las llaves rotas y deja el plan «terminada». */
async function cerrar(db: D1Database, almacen: R2Bucket, plan: PlanVuelta, ahora: Date) {
  const rotas = await db
    .prepare('SELECT COUNT(*) AS n FROM pragma_foreign_key_check')
    .first<{ n: number }>();
  plan.estado = 'terminada';
  plan.terminada = ahora.toISOString();
  plan.llavesRotas = Number(rotas?.n ?? 0);
  if (plan.llavesRotas)
    console.error(
      `vuelta: ${plan.llavesRotas} filas con llaves rotas después de restaurar ${plan.dia}`,
    );
  await guardarPlan(almacen, plan);
  return {
    terminada: true as const,
    tablas: plan.tablas,
    filas: plan.filas,
    llavesRotas: plan.llavesRotas,
  };
}

/**
 * Un paso de la vuelta de la copia de la carpeta `dia`. Sin plan (o con uno terminado, vencido, de
 * otra copia o con `desdeCero`) empieza una vuelta nueva; con uno en curso, la sigue donde quedó.
 */
export async function avanzarVuelta(
  db: D1Database,
  almacen: R2Bucket,
  dia: string,
  opciones: { desdeCero?: boolean; limites?: Partial<LimitesVuelta>; ahora?: () => Date } = {},
): Promise<PasoVuelta> {
  const lim = { ...LIMITES_VUELTA, ...opciones.limites };
  const ahora = opciones.ahora ?? (() => new Date());
  const inicio = Date.now();
  const guardado = await leerPlan(almacen);
  const sigue =
    guardado?.estado === 'cargando' &&
    guardado.dia === dia &&
    !opciones.desdeCero &&
    ahora().getTime() - Date.parse(guardado.empezada) < HORAS_VUELTA_VIGENTE * 3_600_000;
  let plan = sigue ? guardado : null;
  if (plan) {
    // La base manda: su marca se escribe en la misma transacción que cada lote.
    const marca = await leerMarcaVuelta(db);
    if (marca?.plan === plan.empezada) {
      plan.vaciadas = true;
      if (marca.hechos > plan.hechos) {
        plan.hechos = marca.hechos;
        plan.filas = marca.filas;
      }
    } else if (plan.vaciadas) {
      // Vaciada y sin su marca: el último paso ya la cerró (borra la marca en la misma transacción
      // que vuelve a crear los disparadores) y solo faltó anotarlo en el almacén. Si no, no se adivina.
      if (marca || plan.hechos < plan.trozos.length)
        throw new ErrorDatos(
          'No se sabe en qué quedó esta restauración (empezó otra o se cortó): pídela otra vez desde cero.',
          'dia',
          409,
        );
      return cerrar(db, almacen, plan, ahora());
    }
  } else {
    // Si una vuelta anterior quedó a medias, sus disparadores ya no están en la base: se heredan.
    const quitados = guardado?.estado === 'cargando' ? guardado.disparadores : [];
    plan = await armarPlan(db, almacen, dia, ahora(), quitados);
    // El plan se guarda ANTES de vaciar: si se corta aquí, la próxima llamada vuelve a vaciar con
    // la lista de disparadores que se leyó antes de quitarlos.
    await guardarPlan(almacen, plan);
  }
  if (!plan.vaciadas) {
    await vaciar(db, plan, ahora());
    plan.vaciadas = true;
    await guardarPlan(almacen, plan);
  }

  let filasLlamada = 0;
  while (plan.hechos < plan.trozos.length) {
    if (filasLlamada >= lim.filasPorLlamada || Date.now() - inicio >= lim.ms)
      return {
        enCurso: true,
        hechos: plan.hechos,
        de: plan.trozos.length,
        tablas: plan.tablas,
        filas: plan.filas,
      };
    // Un lote: trozos seguidos hasta llenar filasPorLote; un archivo más grande va solo.
    const sentencias: D1PreparedStatement[] = [];
    let filasLote = 0;
    let trozosLote = 0;
    let lleno = false;
    while (!lleno && plan.hechos + trozosLote < plan.trozos.length) {
      const grupo = siguientes(plan, plan.hechos + trozosLote);
      const bajados = await Promise.all(grupo.map((t) => bajar(almacen, t)));
      for (const [k, filas] of bajados.entries()) {
        const t = grupo.at(k);
        if (!t || (trozosLote > 0 && filasLote + filas.length > lim.filasPorLote)) {
          lleno = true;
          break;
        }
        sentencias.push(...inserciones(db, t, filas));
        filasLote += filas.length;
        trozosLote++;
      }
      if (filasLote >= lim.filasPorLote) lleno = true;
    }
    try {
      await db.batch([
        db.prepare('PRAGMA defer_foreign_keys = ON'),
        // Solo si la base sigue en este mismo punto de esta vuelta (nadie más cargó este lote).
        aserto(db, ES_ESTA_VUELTA, CLAVE_VUELTA, plan.empezada, plan.hechos),
        ...sentencias,
        db
          .prepare(
            "UPDATE config SET valor = json_set(valor, '$.hechos', ?2, '$.filas', ?3) WHERE clave = ?1",
          )
          .bind(CLAVE_VUELTA, plan.hechos + trozosLote, plan.filas + filasLote),
        // Se sueltan las llaves de este lote: el padre de una fila puede llegar en un lote siguiente.
        db.prepare('PRAGMA defer_foreign_keys = OFF'),
      ]);
    } catch (e) {
      const marca = await leerMarcaVuelta(db);
      if (marca?.plan !== plan.empezada || marca.hechos !== plan.hechos)
        throw new ErrorDatos(
          'Otra llamada siguió esta restauración al mismo tiempo. Pide el paso siguiente otra vez.',
          'dia',
          409,
        );
      throw e;
    }
    plan.hechos += trozosLote;
    plan.filas += filasLote;
    filasLlamada += filasLote;
    await guardarPlan(almacen, plan);
  }

  // Los disparadores vuelven con su mismo SQL (quitar antes lo hace repetible si se corta aquí). La
  // copia trae dentro su propio turno, su avance, su última copia y su último fallo (los guardaba en
  // `config` mientras copiaba): se sueltan, o la próxima copia quedaría frenada por un copiador que ya
  // no existe o contaría una copia vieja como la última (se vuelve a leer del almacén). Y se borra la
  // marca de la vuelta: desde ahí se puede copiar otra vez.
  await db.batch([
    aserto(db, ES_ESTA_VUELTA, CLAVE_VUELTA, plan.empezada, plan.hechos),
    ...plan.disparadores.flatMap((d) => [
      db.prepare(`DROP TRIGGER IF EXISTS "${d.name}"`),
      db.prepare(d.sql),
    ]),
    db
      .prepare(
        `UPDATE config SET valor = json_remove(valor, '$.dueno', '$.hasta', '$.avance', '$.ultima', '$.error')
          WHERE clave = ? AND json_valid(valor)`,
      )
      .bind(CLAVE_COPIA),
    db.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_VUELTA),
  ]);
  return cerrar(db, almacen, plan, ahora());
}

/**
 * La vuelta entera de una vez, paso tras paso (pruebas y la prueba aislada de las copias). En un
 * sitio, la ruta da un paso por llamada y quien la pide repite mientras diga «enCurso».
 */
export async function restaurarDesdeRespaldo(
  db: D1Database,
  almacen: R2Bucket,
  dia: string,
  limites?: Partial<LimitesVuelta>,
) {
  let paso = await avanzarVuelta(db, almacen, dia, { desdeCero: true, limites });
  while ('enCurso' in paso) paso = await avanzarVuelta(db, almacen, dia, { limites });
  return { tablas: paso.tablas, filas: paso.filas, llavesRotas: paso.llavesRotas };
}
