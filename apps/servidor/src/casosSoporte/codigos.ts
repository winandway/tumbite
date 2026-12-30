import { correoCanonico } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import { idiomaPropioODeZona } from '../idiomaCiudad';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. El código de la persona que pide soporte:
 * tres letras de la ciudad y un número en orden por ciudad («VAL-1», «VIG-2»). Lo llevan el Gerente de
 * Zona, el Gerente de Operaciones y el Fleet Partner. Nunca se repite ni se reutiliza: el número de la
 * ciudad solo sube y el prefijo de una ciudad, una vez dado, no cambia.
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
export const CUENTA_DE_OPERACIONES = `usuarios u
  ON u.telefono_canonico = REPLACE(REPLACE(REPLACE(o.telefono, '+', ''), '-', ''), ' ', '')
 AND u.telefono_verificado_en IS NOT NULL`;

/**
 * El correo de la CUENTA solo cuenta si está confirmado: cualquiera cambia el suyo, y uno mal escrito
 * mandaría los avances de un caso a un desconocido. Sin confirmar, la persona sale «sin correo». (El
 * del panel del Gerente de Zona es aparte: lo pone el equipo al nombrarlo y él no lo cambia solo.)
 */
const CORREO_CONFIRMADO = 'CASE WHEN u.correo_confirmado_en IS NOT NULL THEN u.correo END';

/** ¿Sigue vigente ese Gerente de Operaciones para los casos de soporte? (activo y con su Gerente). */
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
export async function gerenciaVigente(db: D1Database, p: Pick<PersonaSoporte, 'cargo' | 'ref_id'>) {
  if (p.cargo === 'gerente_operaciones') return operacionesVigente(db, p.ref_id);
  const f = await db
    .prepare(
      p.cargo === 'gerente_zona'
        ? 'SELECT 1 AS si FROM gerentes_zona WHERE id = ? AND fin_en IS NULL'
        : 'SELECT 1 AS si FROM socios_flota WHERE id = ? AND activo = 1',
    )
    .bind(p.ref_id)
    .first<{ si: number }>();
  return Boolean(f);
}

/** Los cargos vigentes que todavía no tienen código, del más antiguo al más nuevo. */
const PENDIENTES_SQL = `
  SELECT cargo, ref_id, zona_id, idioma FROM (
    SELECT 'gerente_zona' AS cargo, g.id AS ref_id, g.zona_id, u.idioma AS idioma, g.creado_en
      FROM gerentes_zona g LEFT JOIN usuarios u ON u.id = g.usuario_id WHERE g.fin_en IS NULL
    UNION ALL
    SELECT 'gerente_operaciones', o.id, a.zona_id, o.idioma, o.creado_en
      FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
     WHERE o.estado <> 'quitado' AND ${OPERACIONES_CON_GERENTE}
    UNION ALL
    SELECT 'fleet_partner', s.id, s.zona_id, us.idioma, s.creado_en
      FROM socios_flota s LEFT JOIN usuarios us ON us.id = s.usuario_id WHERE s.activo = 1
  ) c
  WHERE NOT EXISTS (SELECT 1 FROM soporte_personas p WHERE p.cargo = c.cargo AND p.ref_id = c.ref_id)
  ORDER BY c.creado_en, c.ref_id LIMIT ?`;

export const LOTE_CODIGOS = 20;

/**
 * La pasada del reloj: les da código a los que ya existen y a los nuevos, en orden de antigüedad.
 * Sin nadie pendiente no escribe nada.
 */
export async function asignarCodigosPendientes(db: D1Database, max = LOTE_CODIGOS) {
  const { results } = await db.prepare(PENDIENTES_SQL).bind(max).all<CargoPendiente>();
  let dados = 0;
  for (const p of results) {
    const persona = await asegurarPersona(db, {
      cargo: p.cargo,
      refId: p.ref_id,
      zonaId: p.zona_id,
      idioma: p.idioma,
    });
    if (persona) dados++;
  }
  return { pendientes: results.length, dados };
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
  const { results } = await db
    .prepare(
      `SELECT p.id, p.cargo, p.ref_id, p.zona_id, p.codigo, p.correo, p.idioma, p.creado_en
         FROM soporte_personas p
        WHERE (p.cargo = 'gerente_zona' AND p.ref_id IN (
                 SELECT g.id FROM gerentes_zona g JOIN usuarios u ON u.id = g.usuario_id
                   LEFT JOIN agentes a ON a.usuario_id = g.usuario_id AND a.zona_id = g.zona_id
                  WHERE g.fin_en IS NULL
                    AND ((a.correo = ?1 COLLATE NOCASE
                          AND (a.correo <> u.correo COLLATE NOCASE OR u.correo_confirmado_en IS NOT NULL))
                         OR (a.id IS NULL AND u.correo = ?1 COLLATE NOCASE AND u.correo_confirmado_en IS NOT NULL))))
           OR (p.cargo = 'fleet_partner' AND p.ref_id IN (
                 SELECT s.id FROM socios_flota s JOIN usuarios u ON u.id = s.usuario_id
                  WHERE s.activo = 1 AND u.correo = ?1 COLLATE NOCASE AND u.correo_confirmado_en IS NOT NULL))
           OR (p.cargo = 'gerente_operaciones' AND p.ref_id IN (
                 SELECT o.id FROM gerentes_operaciones o JOIN ${CUENTA_DE_OPERACIONES}
                  WHERE o.estado = 'activo' AND ${OPERACIONES_CON_GERENTE}
                    AND u.correo = ?1 COLLATE NOCASE AND u.correo_confirmado_en IS NOT NULL))
        ORDER BY p.creado_en LIMIT 5`,
    )
    .bind(correo.trim().toLowerCase())
    .all<PersonaSoporte>();
  return results;
}

/**
 * Todos los cargos vigentes de las personas detrás de esos cargos: un Gerente con dos ciudades tiene uno
 * por ciudad, aunque su correo solo encuentre el del panel. Cada uno con el nombre de su ciudad.
 */
export async function cargosPorCiudad(db: D1Database, suyas: PersonaSoporte[]) {
  const deZona = suyas.filter((p) => p.cargo === 'gerente_zona').map((p) => p.ref_id);
  if (deZona.length) {
    const { results } = await db
      .prepare(
        `SELECT g.id, g.zona_id, u.idioma FROM gerentes_zona g JOIN usuarios u ON u.id = g.usuario_id
          WHERE g.fin_en IS NULL AND g.usuario_id IN
                (SELECT usuario_id FROM gerentes_zona WHERE id IN (SELECT value FROM json_each(?)))
          ORDER BY g.creado_en LIMIT 20`,
      )
      .bind(JSON.stringify(deZona))
      .all<{ id: string; zona_id: string; idioma: string | null }>();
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
  const f = await db
    .prepare('SELECT correo FROM usuarios WHERE id = ? AND correo_confirmado_en IS NULL')
    .bind(usuarioId)
    .first<{ correo: string }>();
  // Igual que se reconoce a quien escribe: sin los puntos de Gmail ni el «+algo».
  return Boolean(f) && correoCanonico(f?.correo ?? '') === correoCanonico(correo);
}

/** Los cargos de gerencia que tiene una cuenta, cada uno con su código de soporte («VAL-2»). */
export const PERSONAS_DE_CUENTA = `
  SELECT p.id FROM soporte_personas p WHERE
    (p.cargo = 'gerente_zona' AND p.ref_id IN (SELECT id FROM gerentes_zona WHERE usuario_id = ?1))
    OR (p.cargo = 'fleet_partner' AND p.ref_id IN (SELECT id FROM socios_flota WHERE usuario_id = ?1))
    OR (p.cargo = 'gerente_operaciones' AND p.ref_id IN (
      SELECT o.id FROM gerentes_operaciones o JOIN ${CUENTA_DE_OPERACIONES}
       WHERE u.id = ?1))`;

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
  const consulta =
    p.cargo === 'gerente_zona'
      ? `SELECT u.nombre, COALESCE(a.correo, ${CORREO_CONFIRMADO}) AS correo, u.id AS usuario_id
           FROM gerentes_zona g JOIN usuarios u ON u.id = g.usuario_id
           LEFT JOIN agentes a ON a.usuario_id = g.usuario_id AND a.zona_id = g.zona_id
          WHERE g.id = ?`
      : p.cargo === 'gerente_operaciones'
        ? `SELECT o.nombre, ${CORREO_CONFIRMADO} AS correo, u.id AS usuario_id
             FROM gerentes_operaciones o LEFT JOIN ${CUENTA_DE_OPERACIONES}
            WHERE o.id = ?`
        : `SELECT s.nombre, ${CORREO_CONFIRMADO} AS correo, u.id AS usuario_id
             FROM socios_flota s LEFT JOIN usuarios u ON u.id = s.usuario_id WHERE s.id = ?`;
  const f = await db
    .prepare(consulta)
    .bind(p.ref_id)
    .first<{ nombre: string; correo: string | null; usuario_id: string | null }>();
  const correo = (p.correo ?? f?.correo ?? '').trim();
  return {
    nombre: f?.nombre ?? '',
    // Las cuentas creadas sin correo llevan uno de relleno que nadie recibe.
    correo: correo && !/\.invalid$/i.test(correo) ? correo : null,
    usuarioId: f?.usuario_id ?? null,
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
