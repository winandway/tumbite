import { correoCanonico } from '@tumbite/compartido';
import { baseDeLaCuenta, baseDeLaZona, todasLasBases } from '../basesDelPais';
import { nuevoId } from '../cripto';
import { idiomaPropioODeZona } from '../idiomaCiudad';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. El código de la persona que pide soporte:
 * tres letras de la ciudad y un número en orden por ciudad («VAL-1», «VIG-2»). Lo llevan el Gerente de
 * Zona, el Gerente de Operaciones y el Fleet Partner. Nunca se repite ni se reutiliza: el número de la
 * ciudad solo sube y el prefijo de una ciudad, una vez dado, no cambia.
 *
 * C-CASOS-DESDE-EL-ESTADO (1 ene 2027): en todo este módulo `db` es la base de los casos, la central. Los
 * códigos y los números viven ahí. La cuenta, el cargo y los viajes de una persona se leen de la base de
 * SU ciudad (`baseDeLaZona`); un mismo cargo puede haber quedado copiado en otra base y esa copia no vale.
 */
export const CARGOS_SOPORTE = ['gerente_zona', 'gerente_operaciones', 'fleet_partner'] as const;
export type CargoSoporte = (typeof CARGOS_SOPORTE)[number];

export type PersonaSoporte = {
  id: string;
  cargo: CargoSoporte;
  ref_id: string;
  zona_id: string;
  codigo: string;
  correo: string | null;
  idioma: 'es' | 'en';
};

const COLUMNAS = 'id, cargo, ref_id, zona_id, codigo, correo, idioma';

const ARTICULOS = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'y', 'e']);
/** Palabras que comparten muchas ciudades: con ellas el prefijo sale de la palabra que sigue. */
const GENERICAS = new Set([
  'san',
  'santa',
  'santo',
  'puerto',
  'ciudad',
  'villa',
  'nueva',
  'nuevo',
  'new',
  'saint',
  'fort',
  'port',
  'city',
]);

const letras = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z ]/g, ' ')
    .toUpperCase();

/**
 * Los prefijos posibles de una ciudad, del más natural al menos: «El Vigía» → VIG; «San Cristóbal» →
 * SCR; «Puerto Ordaz y San Félix (Ciudad Guayana)» → GUA. Si el primero ya es de otra ciudad se toma
 * el siguiente (Maracay MAR, Maracaibo MRC).
 */
export function prefijosPosibles(nombre: string, codigoCiudad?: string | null): string[] {
  const entre = /\(([^)]+)\)/.exec(nombre)?.[1];
  const todas = letras(entre ?? nombre.replace(/\([^)]*\)/g, ' '))
    .split(/\s+/)
    .filter((p) => p && !ARTICULOS.has(p.toLowerCase()));
  const propias = todas.filter((p) => !GENERICAS.has(p.toLowerCase()));
  // Lo que va entre paréntesis es el nombre con que se conoce la ciudad: «(Ciudad Guayana)» → GUA.
  const palabras = entre && propias.length ? propias : todas;
  const principal = propias[0] ?? palabras[0] ?? '';
  const todo = palabras.join('');
  const salida: string[] = [];
  const sumar = (c: string) => {
    const limpio = c.replace(/[^A-Z]/g, '');
    if (limpio.length === 3 && !salida.includes(limpio)) salida.push(limpio);
  };
  const propio = letras(codigoCiudad ?? '').replace(/\s/g, '');
  if (propio.length === 3) sumar(propio);
  const generica = palabras[0] && GENERICAS.has(palabras[0].toLowerCase()) && propias.length > 0;
  // «San Cristóbal» → SCR: la inicial de la palabra común y dos letras de la propia.
  if (generica) sumar(`${palabras[0]?.charAt(0) ?? ''}${principal.slice(0, 2)}`);
  else sumar(principal.slice(0, 3));
  const consonantes = principal.slice(1).replace(/[AEIOU]/g, '');
  sumar(`${principal.charAt(0)}${consonantes.slice(0, 2)}`);
  if (generica) sumar(principal.slice(0, 3));
  if (palabras.length >= 3) sumar(palabras.map((p) => p.charAt(0)).join(''));
  // Lo demás: las dos primeras letras y cada letra que sigue; y al final, cualquier letra.
  for (const l of todo.slice(2)) sumar(`${todo.slice(0, 2)}${l}`);
  for (const l of todo.slice(1)) for (const m of todo.slice(2)) sumar(`${todo.charAt(0)}${l}${m}`);
  const base = (todo || 'X').charAt(0);
  for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
    for (const m of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') sumar(`${base}${l}${m}`);
  return salida;
}

/** El prefijo de la ciudad. La primera vez lo elige (único) y lo deja escrito para siempre. */
export async function prefijoDeCiudad(db: D1Database, zonaId: string): Promise<string | null> {
  const ya = await db
    .prepare('SELECT prefijo FROM soporte_ciudades WHERE zona_id = ?')
    .bind(zonaId)
    .first<{ prefijo: string }>();
  if (ya) return ya.prefijo;
  const zona = await db
    .prepare('SELECT nombre, codigo_ciudad FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ nombre: string; codigo_ciudad: string | null }>();
  if (!zona) return null;
  for (const prefijo of prefijosPosibles(zona.nombre, zona.codigo_ciudad)) {
    // Dos ciudades a la vez no se quedan con el mismo: gana la que escribe primero.
    await db
      .prepare(
        `INSERT INTO soporte_ciudades (zona_id, prefijo)
         SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM soporte_ciudades WHERE prefijo = ?2)
         ON CONFLICT(zona_id) DO NOTHING`,
      )
      .bind(zonaId, prefijo)
      .run()
      .catch(() => null);
    const puesto = await db
      .prepare('SELECT prefijo FROM soporte_ciudades WHERE zona_id = ?')
      .bind(zonaId)
      .first<{ prefijo: string }>();
    if (puesto) return puesto.prefijo;
  }
  return null;
}

/** La persona de ese cargo, con su código. Si todavía no tiene, se le da el siguiente de su ciudad. */
export async function asegurarPersona(
  db: D1Database,
  d: { cargo: CargoSoporte; refId: string; zonaId: string; idioma?: string | null },
): Promise<PersonaSoporte | null> {
  const leer = () =>
    db
      .prepare(`SELECT ${COLUMNAS} FROM soporte_personas WHERE cargo = ? AND ref_id = ?`)
      .bind(d.cargo, d.refId)
      .first<PersonaSoporte>();
  const ya = await leer();
  if (ya) return ya;
  const prefijo = await prefijoDeCiudad(db, d.zonaId);
  if (!prefijo) return null;
  const c = await db
    .prepare('UPDATE soporte_ciudades SET n = n + 1 WHERE zona_id = ? RETURNING n')
    .bind(d.zonaId)
    .first<{ n: number }>();
  if (!c?.n) return null;
  // Si otra petición le dio código a la misma persona mientras tanto, ese número queda sin usar: un
  // hueco no importa; un código repetido, sí.
  await db
    .prepare(
      `INSERT INTO soporte_personas (id, cargo, ref_id, zona_id, codigo, idioma)
       VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(cargo, ref_id) DO NOTHING`,
    )
    .bind(
      nuevoId(),
      d.cargo,
      d.refId,
      d.zonaId,
      `${prefijo}-${c.n}`,
      // C-ZONA-IDIOMA: sin idioma propio (no tiene cuenta), el de su ciudad.
      await idiomaPropioODeZona(db, d.idioma, d.zonaId),
    )
    .run();
  return leer();
}

type CargoPendiente = {
  cargo: CargoSoporte;
  ref_id: string;
  zona_id: string;
  idioma: string | null;
};

/**
 * Un Gerente de Operaciones trabaja para un Gerente de Zona: en los casos de soporte solo cuenta como
 * vigente mientras ese Gerente lo esté. (Que al quitar a un Gerente su Gerente de Operaciones siga
 * activo en el resto del sistema es de otro módulo; aquí no se le abre nada.) Va sobre el alias «o».
 */
export const OPERACIONES_CON_GERENTE = `EXISTS (
  SELECT 1 FROM agentes ag JOIN gerentes_zona gz
    ON gz.usuario_id = ag.usuario_id AND gz.zona_id = ag.zona_id AND gz.fin_en IS NULL
   WHERE ag.id = o.agente_id)`;
/**
 * La cuenta de un Gerente de Operaciones se halla por su celular, y solo vale si esa cuenta lo
 * CONFIRMÓ: sin eso, cualquiera que registre el número con otro correo recibiría sus casos. Sobre «o».
 */
const CELULAR_DE_OPERACIONES = `REPLACE(REPLACE(REPLACE(o.telefono, '+', ''), '-', ''), ' ', '')`;
export const CUENTA_DE_OPERACIONES = `usuarios u
  ON u.telefono_canonico = ${CELULAR_DE_OPERACIONES}
 AND u.telefono_verificado_en IS NOT NULL`;

/**
 * El correo de la CUENTA solo cuenta si está confirmado: cualquiera cambia el suyo, y uno mal escrito
 * mandaría los avances de un caso a un desconocido. Sin confirmar, la persona sale «sin correo». (El
 * del panel del Gerente de Zona es aparte: lo pone el equipo al nombrarlo y él no lo cambia solo.)
 */
const CORREO_CONFIRMADO = (u: string) =>
  `CASE WHEN ${u}.correo_confirmado_en IS NOT NULL THEN ${u}.correo END`;

/** ¿Sigue vigente ese Gerente de Operaciones? (activo y con su Gerente). `db` es la base de su ciudad. */
export async function operacionesVigente(db: D1Database, operadorId: string) {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM gerentes_operaciones o
        WHERE o.id = ? AND o.estado = 'activo' AND ${OPERACIONES_CON_GERENTE}`,
    )
    .bind(operadorId)
    .first<{ si: number }>();
  return Boolean(f);
}

/** ¿Sigue vigente el cargo detrás de esa persona de soporte? Vale para los tres cargos. */
export async function gerenciaVigente(
  db: D1Database,
  p: Pick<PersonaSoporte, 'cargo' | 'ref_id' | 'zona_id'>,
) {
  const suya = await baseDeLaZona(db, p.zona_id);
  if (p.cargo === 'gerente_operaciones') return operacionesVigente(suya, p.ref_id);
  const f = await suya
    .prepare(
      p.cargo === 'gerente_zona'
        ? 'SELECT 1 AS si FROM gerentes_zona WHERE id = ? AND fin_en IS NULL'
        : 'SELECT 1 AS si FROM socios_flota WHERE id = ? AND activo = 1',
    )
    .bind(p.ref_id)
    .first<{ si: number }>();
  return Boolean(f);
}

/** Lo que da `consulta` en cada base, solo los cargos que son de una ciudad de ESA base. */
async function cargosDeCadaBase<T extends { zona_id: string }>(
  db: D1Database,
  consulta: (b: D1Database) => D1PreparedStatement,
) {
  const salida: T[] = [];
  for (const b of await todasLasBases(db))
    for (const f of (await consulta(b).all<T>()).results)
      if ((await baseDeLaZona(db, f.zona_id)) === b) salida.push(f);
  return salida;
}

/** Los cargos vigentes de una base, del más antiguo al más nuevo. */
const VIGENTES_SQL = `
  SELECT 'gerente_zona' AS cargo, g.id AS ref_id, g.zona_id, u.idioma AS idioma, g.creado_en
    FROM gerentes_zona g LEFT JOIN usuarios u ON u.id = g.usuario_id WHERE g.fin_en IS NULL
  UNION ALL
  SELECT 'gerente_operaciones', o.id, a.zona_id, o.idioma, o.creado_en
    FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
   WHERE o.estado <> 'quitado' AND ${OPERACIONES_CON_GERENTE}
  UNION ALL
  SELECT 'fleet_partner', s.id, s.zona_id, us.idioma, s.creado_en
    FROM socios_flota s LEFT JOIN usuarios us ON us.id = s.usuario_id WHERE s.activo = 1
  ORDER BY 5, 2`;

export const LOTE_CODIGOS = 20;

/**
 * La pasada del reloj: les da código a los que ya existen y a los nuevos, en orden de antigüedad.
 * Sin nadie pendiente no escribe nada.
 */
export async function asignarCodigosPendientes(db: D1Database, max = LOTE_CODIGOS) {
  const vigentes = await cargosDeCadaBase<CargoPendiente & { creado_en: string }>(db, (b) =>
    b.prepare(VIGENTES_SQL),
  );
  // Cada base viene en orden; entre varias, se ordenan juntas.
  vigentes.sort((a, b) => orden(a.creado_en, b.creado_en) || orden(a.ref_id, b.ref_id));
  const { results } = await db
    .prepare(
      `SELECT c.key AS i FROM json_each(?1) c
        WHERE NOT EXISTS (SELECT 1 FROM soporte_personas p
                WHERE p.cargo = json_extract(c.value, '$.c') AND p.ref_id = json_extract(c.value, '$.r'))
        ORDER BY c.key LIMIT ?2`,
    )
    .bind(enLista(vigentes), max)
    .all<{ i: number }>();
  const pendientes = results.flatMap((r) => vigentes.at(Number(r.i)) ?? []);
  let dados = 0;
  for (const p of pendientes) {
    const persona = await asegurarPersona(db, {
      cargo: p.cargo,
      refId: p.ref_id,
      zonaId: p.zona_id,
      idioma: p.idioma,
    });
    if (persona) dados++;
  }
  return { pendientes: pendientes.length, dados };
}

const orden = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** Unos cargos como lista JSON, para preguntar por todos en una sola lectura. */
const enLista = (cargos: { cargo: CargoSoporte; ref_id: string }[]) =>
  JSON.stringify(cargos.map((c) => ({ c: c.cargo, r: c.ref_id })));

/** Las personas de soporte de esos cargos, de la más antigua a la más nueva. */
async function personasDeCargos(
  db: D1Database,
  cargos: { cargo: CargoSoporte; ref_id: string }[],
  max: number,
) {
  if (!cargos.length) return [];
  const { results } = await db
    .prepare(
      `SELECT p.id, p.cargo, p.ref_id, p.zona_id, p.codigo, p.correo, p.idioma
         FROM json_each(?) c JOIN soporte_personas p
           ON p.cargo = json_extract(c.value, '$.c') AND p.ref_id = json_extract(c.value, '$.r')
        ORDER BY p.creado_en, p.rowid LIMIT ?`,
    )
    .bind(enLista(cargos), max)
    .all<PersonaSoporte>();
  return results;
}

export async function personaPorCodigo(db: D1Database, codigo: string) {
  const limpio = codigo.trim().toUpperCase();
  if (!/^[A-Z]{3}-\d{1,6}$/.test(limpio)) return null;
  return db
    .prepare(`SELECT ${COLUMNAS} FROM soporte_personas WHERE codigo = ?`)
    .bind(limpio)
    .first<PersonaSoporte>();
}

export async function personaPorId(db: D1Database, id: string) {
  return db
    .prepare(`SELECT ${COLUMNAS} FROM soporte_personas WHERE id = ?`)
    .bind(id)
    .first<PersonaSoporte>();
}

/**
 * Las gerencias VIGENTES cuya CUENTA tiene ese correo. Solo lee. Casi siempre es una; alguien con dos
 * cargos da dos. A propósito no mira el correo que la persona guardó para recibir sus casos: ese lo
 * escribe ella misma, sin confirmar, y con él lo que un tercero mande a soporte desde esa dirección
 * acabaría en los casos de la gerencia. Tampoco cuenta un cargo que ya terminó: quien dejó de ser
 * gerencia escribe a soporte como cualquier persona. Y el correo de la cuenta tiene que estar
 * CONFIRMADO: cualquiera puede cambiar el suyo a una dirección ajena, y sin confirmar no prueba nada
 * (el del panel del Gerente de Zona lo pone el equipo; si es el mismo de su cuenta, también tiene que
 * estar confirmado). Con un correo sin confirmar nunca se abre nada solo.
 */
export async function gerenciasVigentesPorCorreo(db: D1Database, correo: string) {
  const escrito = correo.trim().toLowerCase();
  // Primero las cuentas con ese correo, en la base donde vivan (un reflejo no es una cuenta).
  const cuentas: { id: string; confirmado: number; celular: string | null }[] = [];
  for (const b of await todasLasBases(db))
    cuentas.push(
      ...(
        await b
          .prepare(
            `SELECT id, correo_confirmado_en IS NOT NULL AS confirmado,
                    CASE WHEN telefono_verificado_en IS NOT NULL THEN telefono_canonico END AS celular
               FROM usuarios WHERE correo = ? COLLATE NOCASE AND clave_hash <> '!reflejo' LIMIT 5`,
          )
          .bind(escrito)
          .all<(typeof cuentas)[number]>()
      ).results,
    );
  const confirmadas = cuentas.filter((c) => Number(c.confirmado) === 1);
  const suyas = JSON.stringify(confirmadas.map((c) => c.id));
  const sinConfirmar = JSON.stringify(
    cuentas.filter((c) => !confirmadas.includes(c)).map((c) => c.id),
  );
  const celulares = JSON.stringify(confirmadas.flatMap((c) => c.celular || []));
  // Y después sus cargos vigentes, en la base de cada ciudad.
  const cargos = await cargosDeCadaBase<CargoPendiente>(db, (b) =>
    b
      .prepare(
        `SELECT 'gerente_zona' AS cargo, g.id AS ref_id, g.zona_id FROM gerentes_zona g
           LEFT JOIN agentes a ON a.usuario_id = g.usuario_id AND a.zona_id = g.zona_id
          WHERE g.fin_en IS NULL
            AND ((a.correo = ?1 COLLATE NOCASE
                  AND g.usuario_id NOT IN (SELECT value FROM json_each(?3)))
                 OR (a.id IS NULL AND g.usuario_id IN (SELECT value FROM json_each(?2))))
         UNION ALL
         SELECT 'fleet_partner', s.id, s.zona_id FROM socios_flota s
          WHERE s.activo = 1 AND s.usuario_id IN (SELECT value FROM json_each(?2))
         UNION ALL
         SELECT 'gerente_operaciones', o.id, t.zona_id
           FROM gerentes_operaciones o JOIN agentes t ON t.id = o.agente_id
          WHERE o.estado = 'activo' AND ${OPERACIONES_CON_GERENTE}
            AND ${CELULAR_DE_OPERACIONES} IN (SELECT value FROM json_each(?4))`,
      )
      .bind(escrito, suyas, sinConfirmar, celulares),
  );
  return personasDeCargos(db, cargos, 5);
}

/**
 * Todos los cargos vigentes de las personas detrás de esos cargos: un Gerente con dos ciudades tiene uno
 * por ciudad, aunque su correo solo encuentre el del panel. Cada uno con el nombre de su ciudad.
 */
export async function cargosPorCiudad(db: D1Database, suyas: PersonaSoporte[]) {
  const deZona = suyas.filter((p) => p.cargo === 'gerente_zona');
  if (deZona.length) {
    const cuentas = await cuentasDeGerencias(db, deZona);
    const ids = JSON.stringify([...cuentas.values()].flatMap((c) => c.usuarioId ?? []));
    const results = await cargosDeCadaBase<{
      id: string;
      zona_id: string;
      idioma: string | null;
      creado_en: string;
    }>(db, (b) =>
      b
        .prepare(
          `SELECT g.id, g.zona_id, u.idioma, g.creado_en
             FROM gerentes_zona g JOIN usuarios u ON u.id = g.usuario_id
            WHERE g.fin_en IS NULL AND g.usuario_id IN (SELECT value FROM json_each(?))
            ORDER BY g.creado_en LIMIT 20`,
        )
        .bind(ids),
    );
    results.sort((a, b) => orden(a.creado_en, b.creado_en));
    for (const g of results) {
      if (suyas.some((p) => p.ref_id === g.id)) continue;
      const otra = await asegurarPersona(db, {
        cargo: 'gerente_zona',
        refId: g.id,
        zonaId: g.zona_id,
        idioma: g.idioma,
      });
      if (otra) suyas = [...suyas, otra];
    }
  }
  const { results: zonas } = await db
    .prepare('SELECT id, nombre FROM zonas WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(suyas.map((p) => p.zona_id)))
    .all<{ id: string; nombre: string }>();
  // Una por ciudad: la primera, que es la del cargo más antiguo.
  return zonas.flatMap((z) => {
    const persona = suyas.find((p) => p.zona_id === z.id);
    return persona ? [{ persona, ciudad: z.nombre }] : [];
  });
}

const enPalabras = (t: string) => ` ${letras(t).toLowerCase().replace(/\s+/g, ' ').trim()} `;

/** La única ciudad de esa lista que nombra un texto. Con ninguna o con más de una, null. */
export function ciudadNombrada<T extends { ciudad: string }>(texto: string, opciones: T[]) {
  const t = enPalabras(texto);
  const dichas = opciones.filter((o) =>
    // «Puerto Ordaz (Ciudad Guayana)» se nombra de las dos formas.
    o.ciudad
      .split(/[(),/·-]/)
      .map(enPalabras)
      .some((p) => p.trim().length >= 4 && t.includes(p)),
  );
  return dichas.length === 1 ? (dichas[0] ?? null) : null;
}

/**
 * ¿Ese correo es el de la CUENTA de la persona y está sin confirmar? Pasa con el Gerente de Zona cuyo
 * correo del panel es el mismo de su cuenta. Los avances le siguen llegando, pero lo que escriba desde
 * ahí no abre ni reabre nada solo: lo ve una persona del equipo.
 */
export async function esCorreoSinConfirmar(
  db: D1Database,
  usuarioId: string | null,
  correo: string,
) {
  if (!usuarioId) return false;
  const suya = await baseDeLaCuenta(db, usuarioId);
  const f = await suya
    .prepare('SELECT correo FROM usuarios WHERE id = ? AND correo_confirmado_en IS NULL')
    .bind(usuarioId)
    .first<{ correo: string }>();
  // Igual que se reconoce a quien escribe: sin los puntos de Gmail ni el «+algo».
  return Boolean(f) && correoCanonico(f?.correo ?? '') === correoCanonico(correo);
}

/** Los cargos de gerencia que tiene o tuvo una cuenta, cada uno con su código de soporte («VAL-2»). */
export async function personasDeCuenta(db: D1Database, usuarioId: string) {
  const bases = await todasLasBases(db);
  // Con varias bases, su celular confirmado sale de la cuenta viva: su cargo puede estar en otra.
  const celular =
    bases.length > 1
      ? await (
          await baseDeLaCuenta(db, usuarioId)
        )
          .prepare(
            'SELECT telefono_canonico FROM usuarios WHERE id = ? AND telefono_verificado_en IS NOT NULL',
          )
          .bind(usuarioId)
          .first<string>('telefono_canonico')
      : null;
  const cargos: { cargo: CargoSoporte; ref_id: string }[] = [];
  for (const b of bases)
    cargos.push(
      ...(
        await b
          .prepare(
            `SELECT 'gerente_zona' AS cargo, id AS ref_id FROM gerentes_zona WHERE usuario_id = ?1
             UNION ALL SELECT 'fleet_partner', id FROM socios_flota WHERE usuario_id = ?1
             UNION ALL SELECT 'gerente_operaciones', o.id FROM gerentes_operaciones o
              WHERE ${CELULAR_DE_OPERACIONES} = COALESCE(?2, (SELECT telefono_canonico FROM usuarios
                      WHERE id = ?1 AND telefono_verificado_en IS NOT NULL))`,
          )
          .bind(usuarioId, celular)
          .all<(typeof cargos)[number]>()
      ).results,
    );
  // El mismo cargo puede estar copiado en dos bases: cuenta una vez.
  return personasDeCargos(
    db,
    [...new Map(cargos.map((c) => [`${c.cargo}:${c.ref_id}`, c])).values()],
    200,
  );
}

export type CuentaDeGerencia = {
  nombre: string;
  usuarioId: string | null;
  /** El correo de su panel (Gerente de Zona): lo pone el equipo al nombrarlo. */
  panel: string | null;
  /** A dónde se le escribe: el de su panel o, si no, el de su cuenta si está confirmado. */
  correo: string | null;
};

/**
 * La cuenta detrás de cada gerencia, leída de la base de su ciudad: una lectura por base. Si allí la cuenta
 * no está o es solo un reflejo (vive en otro estado), se lee de donde vive.
 */
export async function cuentasDeGerencias(
  db: D1Database,
  personas: Pick<PersonaSoporte, 'id' | 'cargo' | 'ref_id' | 'zona_id'>[],
) {
  const salida = new Map<string, CuentaDeGerencia>();
  const porBase = new Map<D1Database, Map<string, (typeof personas)[number]>>();
  for (const p of personas) {
    const b = await baseDeLaZona(db, p.zona_id);
    porBase.set(b, (porBase.get(b) ?? new Map()).set(p.id, p));
  }
  const varias = (await todasLasBases(db)).length > 1;
  for (const [b, suyas] of porBase) {
    const lista = [...suyas.values()];
    const { results } = await b
      .prepare(
        `SELECT j.key AS i, COALESCE(s.nombre, o.nombre, cu.nombre, '') AS nombre, cu.id AS usuario_id,
                a.correo AS panel, ${CORREO_CONFIRMADO('cu')} AS correo,
                cu.clave_hash = '!reflejo' AS reflejo, ${CELULAR_DE_OPERACIONES} AS celular
           FROM json_each(?) j
           LEFT JOIN gerentes_zona g
             ON json_extract(j.value, '$.c') = 'gerente_zona' AND g.id = json_extract(j.value, '$.r')
           LEFT JOIN agentes a ON a.usuario_id = g.usuario_id AND a.zona_id = g.zona_id
           LEFT JOIN socios_flota s
             ON json_extract(j.value, '$.c') = 'fleet_partner' AND s.id = json_extract(j.value, '$.r')
           LEFT JOIN gerentes_operaciones o
             ON json_extract(j.value, '$.c') = 'gerente_operaciones' AND o.id = json_extract(j.value, '$.r')
           LEFT JOIN ${CUENTA_DE_OPERACIONES}
           LEFT JOIN usuarios cu ON cu.id = COALESCE(g.usuario_id, s.usuario_id, u.id)`,
      )
      .bind(enLista(lista))
      .all<{
        i: number;
        nombre: string;
        usuario_id: string | null;
        panel: string | null;
        correo: string | null;
        reflejo: number | null;
        celular: string | null;
      }>();
    for (const f of results) {
      const p = lista.at(Number(f.i));
      if (!p || salida.has(p.id)) continue;
      const viva =
        varias && (Number(f.reflejo) === 1 || (!f.usuario_id && f.celular))
          ? await cuentaViva(db, f.usuario_id, f.celular)
          : null;
      const correo = viva ? viva.correo : f.correo;
      salida.set(p.id, {
        nombre: (p.cargo === 'gerente_zona' && viva?.nombre) || f.nombre,
        usuarioId: viva?.id ?? f.usuario_id,
        panel: f.panel,
        correo: f.panel ?? correo,
      });
    }
  }
  return salida;
}

/** Una cuenta por su id (o por su celular confirmado), en la base donde vive de verdad. */
async function cuentaViva(db: D1Database, id: string | null, celular: string | null) {
  for (const b of await todasLasBases(db)) {
    const f = await b
      .prepare(
        `SELECT u.id, u.nombre, ${CORREO_CONFIRMADO('u')} AS correo FROM usuarios u
          WHERE ${id ? 'u.id = ?' : 'u.telefono_canonico = ? AND u.telefono_verificado_en IS NOT NULL'}
            AND u.clave_hash <> '!reflejo'`,
      )
      .bind(id ?? celular)
      .first<{ id: string; nombre: string; correo: string | null }>();
    if (f) return f;
  }
  return null;
}

export type ContactoSoporte = {
  nombre: string;
  correo: string | null;
  usuarioId: string | null;
  ciudad: string;
  pais: string;
};

/**
 * El nombre, el correo y la ciudad de la persona, leídos de su cargo. El correo que ella dejó para sus
 * casos manda; si no dejó ninguno, el de su cuenta.
 */
export async function contactoDe(db: D1Database, p: PersonaSoporte): Promise<ContactoSoporte> {
  const zona = await db
    .prepare('SELECT nombre, pais FROM zonas WHERE id = ?')
    .bind(p.zona_id)
    .first<{ nombre: string; pais: string }>();
  const f = (await cuentasDeGerencias(db, [p])).get(p.id);
  const correo = (p.correo ?? f?.correo ?? '').trim();
  return {
    nombre: f?.nombre ?? '',
    // Las cuentas creadas sin correo llevan uno de relleno que nadie recibe.
    correo: correo && !/\.invalid$/i.test(correo) ? correo : null,
    usuarioId: f?.usuarioId ?? null,
    ciudad: zona?.nombre ?? '',
    pais: (zona?.pais ?? '').toUpperCase(),
  };
}

export async function guardarCorreoDePersona(db: D1Database, personaId: string, correo: string) {
  await db
    .prepare('UPDATE soporte_personas SET correo = ? WHERE id = ?')
    .bind(correo.trim().toLowerCase(), personaId)
    .run();
}
