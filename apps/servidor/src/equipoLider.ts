import { type ComercioEquipo, comerciosDelEquipo } from './comerciosEquipo';
import { baseReal } from './agrupador';
import { barraActivacion } from './activacion';
import { agrupador } from './agrupador';
import { z } from 'zod';
import {
  type HallazgoEquipo,
  LETRAS_PARA_BUSCAR,
  MAX_LETRAS_BUSQUEDA,
  coincideEnEquipo,
} from '@tumbite/compartido';
import { esBaseOcupada } from './baseOcupada';
import { type ClientesDelGerente, clientesDelGerente } from './clientesGerente';
import { gerenteDeLaZona } from './ciudadDeSuGerente';
import type { Env } from './env';
import { faltanDeBarra } from './kycSimple';
import { notificar } from './notificaciones';
import { ErrorDatos } from './validar';

/**
 * C-EQUIPO-LIDER-CUENTA y C-EQUIPO-LIDER-REYES (29 nov 2026, Richard: «a Yuswaldo le sale todo en
 * cero aunque hay gente registrada con su código… que vean todo lo de su gente») — todos los países.
 *
 * Lo que ve el líder de un equipo (o de una línea, que es un equipo con datos de más) en «Mi equipo»:
 * - CUENTA DESDE EL REGISTRO: «Registrados» son los miembros MÁS las solicitudes pendientes. Antes solo
 *   contaba `miembros_equipo`, y quien se registraba con el código de una línea quedaba en
 *   `pedidos_linea` (esperando que el líder lo acepte): el líder veía cero y no sabía que tenía que
 *   aceptarlo.
 * - CADA PERSONA con su luz: conectado ahora, si puede trabajar y qué le falta, con la MISMA pieza que la
 *   luz «Puede trabajar» del superadmin y que el reparto (`barraActivacion` + `faltanDeBarra`). Nunca
 *   otro cálculo.
 * - Para ayudarla: su celular (WhatsApp y llamar). Nada sensible: ni documentos, ni fotos, ni cédula,
 *   ni correo, ni saldo.
 * - SOLO SU EQUIPO: se decide aquí, en el servidor, con el líder de la sesión. Pedir otro equipo es 403.
 *
 * Solo LEE (mirar no escribe).
 */

/** Cuántas personas se miran con su luz por pantalla (la barra lee unas pocas filas por persona). */
export const TOPE_PERSONAS_EQUIPO = 200;

export type PersonaEquipo = {
  id: string;
  nombre: string;
  /** Su celular con «+», para WhatsApp y llamar. */
  telefono: string | null;
  /** `miembro` ya está en el equipo; `solicitud` se registró con el código y espera que lo acepten. */
  estado: 'miembro' | 'solicitud';
  desde: string;
  /** Su servicio quedó aprobado por el equipo de Divoox (lo mismo que cuenta el superadmin). */
  aprobado: boolean;
  /** Conectado y recibiendo carreras ahora mismo. */
  conectado: boolean;
  /**
   * C-ESTADO-MIEMBRO (2 dic 2026): la última vez que la app mandó su ubicación (fecha de la base, UTC),
   * para «Conectado hace X». Se LEE de `repartidores.ubicacion_en` (ninguna escritura nueva).
   */
  vistoEn: string | null;
  /**
   * C-EQUIPO-CONTACTAR (6 dic 2026): su vehículo (el último que no está retirado, primero el aprobado),
   * para que el Gerente sepa a quién llamar cuando le piden un carro o una moto. Sin documentos.
   */
  vehiculo: { tipo: string; placa: string; marca: string; modelo: string } | null;
  /**
   * C-EQUIPO-CONTACTAR: dónde está, SOLO si está conectado, libre (no en una carrera) y en la ciudad del
   * equipo, con una ubicación de los últimos 15 minutos. Desconectado o en viaje: nunca.
   */
  ubicacion: { lat: number; lng: number } | null;
  /** C-GERENTE-VE-CON-PERMISO: aceptó en Driver que su líder lo vea en el mapa. */
  comparteUbicacion: boolean;
  /** C-FICHA-FALTA: en una carrera ahora mismo (asignada o en curso). */
  trabajando: boolean;
  /** C-FICHA-FALTA: entró al equipo con el código del Gerente (no lo puso el equipo de Divoox). */
  directo: boolean;
  /** La luz verde «Puede trabajar». */
  puede: boolean;
  /** Su ciudad todavía no abre. */
  enEspera: boolean;
  /**
   * Lo que le falta para trabajar, en orden, y quién lo hace (el conductor o el equipo de Divoox). Con
   * `falta`, la falta detallada que ve el conductor en Driver (la ficha de `fichaFalta` la usa).
   */
  faltan: { clave: string; quien: string; falta?: string }[];
  /** En qué paso va: los pasos hechos de los que cuentan. */
  hechos: number;
  total: number;
  carreras: number;
  /** Hizo al menos una carrera en los últimos 7 días. */
  activo: boolean;
};

export type ContadoresEquipo = {
  registrados: number;
  aprobados: number;
  listos: number;
  conectados: number;
  /** C-FICHA-FALTA: en una carrera ahora mismo. */
  trabajando: number;
  /** C-FICHA-FALTA: entraron con su código. */
  directos: number;
  lesFalta: number;
  solicitudes: number;
  activos: number;
  carreras: number;
};

export type VistaEquipoLider = {
  id: string;
  nombre: string;
  codigo: string;
  zonaId: string;
  ciudad: string;
  linea: boolean;
  contadores: ContadoresEquipo;
  personas: PersonaEquipo[];
  /** C-EQUIPO-GRANDE-SE-BUSCA: hay más gente que la que trae `personas`; el resto se busca. */
  parcial: boolean;
  /** C-MIS-COMERCIOS: los comercios del equipo. */
  comercios: ComercioEquipo[];
  /**
   * C-CLIENTES-GERENTE-OFICIAL: los clientes que llegaron sin código a su ciudad, solo si es el Gerente
   * oficial (o ya tiene alguno anotado). Sin dinero: solo para ayudarles.
   */
  clientes?: ClientesDelGerente;
};

/** El equipo activo del que es líder (uno por líder). */
/**
 * El equipo activo de un líder. C-GERENTE-DOS-ZONAS: un Gerente de varias zonas tiene un equipo por
 * zona; con `zonaId` se toma el de esa zona, sin ella el más antiguo (su zona principal).
 */
export async function equipoDe(db: D1Database, liderId: string, zonaId?: string | null) {
  return db
    .prepare(
      `SELECT e.id, e.nombre, e.codigo, e.zona_id, (SELECT nombre FROM zonas WHERE id = e.zona_id) AS ciudad,
         EXISTS (SELECT 1 FROM lineas l WHERE l.equipo_id = e.id) AS linea
         FROM equipos e WHERE e.lider_id = ?1 AND e.activo = 1 AND (?2 IS NULL OR e.zona_id = ?2)
        ORDER BY e.creado_en LIMIT 1`,
    )
    .bind(liderId, zonaId ?? null)
    .first<{
      id: string;
      nombre: string;
      codigo: string;
      zona_id: string;
      ciudad: string | null;
      linea: number;
    }>();
}

/** El equipo que se pide, solo si es suyo (403 si no); sin pedir uno, el de la zona o el principal. */
async function equipoPedido(
  db: D1Database,
  liderId: string,
  pedido?: string | null,
  zonaId?: string | null,
) {
  // C-GERENTE-DOS-ZONAS: si pide un equipo suyo (de cualquiera de sus zonas), se toma ese.
  const zonaPedida = pedido
    ? (
        await db
          .prepare('SELECT zona_id FROM equipos WHERE id = ? AND lider_id = ? AND activo = 1')
          .bind(pedido, liderId)
          .first<{ zona_id: string }>()
      )?.zona_id
    : null;
  const e = await equipoDe(db, liderId, zonaPedida ?? zonaId);
  if (pedido && pedido !== e?.id)
    throw new ErrorDatos('Solo puedes ver a tu propio equipo.', undefined, 403);
  return e;
}

/**
 * La vista del líder. `pedido`: el equipo que pide la pantalla (si pide uno que no es el suyo, 403).
 * Sin equipo propio devuelve `null`.
 */
export async function equipoDelLider(
  db: D1Database,
  liderId: string,
  env?: Env,
  pedido?: string | null,
  zonaId?: string | null,
): Promise<VistaEquipoLider | null> {
  const e = await equipoPedido(db, liderId, pedido, zonaId);
  if (!e) return null;
  // C-EQUIPO-SIN-N-MAS-1: la vista del equipo se guarda un minuto (por equipo, en la memoria del
  // servidor; mirar no escribe en la base). El panel del Gerente, el mapa y Driver la piden seguido.
  let guardada = guardadas(db).get(e.id);
  if (guardada && guardada.hasta > Date.now()) return guardada.vista;
  // C-BASE-OCUPADA: la vista también se comparte entre las copias del servidor (cada una tenía su
  // propia memoria y la volvía a armar: miles de lecturas por copia y por minuto).
  const compartida = await leerCompartida(e.id);
  if (compartida && (!guardada || compartida.armada > guardada.armada)) {
    guardada = {
      hasta: compartida.armada + MS_VISTA_GUARDADA,
      vista: compartida.vista,
      armada: compartida.armada,
    };
    guardadas(db).set(e.id, guardada);
    if (guardada.hasta > Date.now()) return guardada.vista;
  }
  // C-BASE-OCUPADA (15 dic 2026): la vista de un equipo grande son miles de lecturas. Si la base está
  // saturada, se entrega la última vista (hasta diez minutos) en vez de un error: nunca se vuelve a
  // cargar a una base que ya no da abasto. (Nada de una promesa compartida entre peticiones: lo prohíbe
  // C-SIN-PROMESA-COMPARTIDA; lo compartido entre peticiones y copias es el caché de abajo.)
  try {
    const vista = await armarVista(db, liderId, e, env);
    const armada = Date.now();
    guardadas(db).set(e.id, { hasta: armada + MS_VISTA_GUARDADA, vista, armada });
    await guardarCompartida(e.id, vista, armada);
    return vista;
  } catch (err) {
    if (guardada && esBaseOcupada(err) && Date.now() - guardada.armada < MS_VISTA_VIEJA_SIRVE)
      return guardada.vista;
    throw err;
  }
}

/** C-BASE-OCUPADA: hasta cuándo sirve la última vista si la base está saturada. */
export const MS_VISTA_VIEJA_SIRVE = 10 * 60_000;

/** C-EQUIPO-SIN-N-MAS-1: cuánto se guarda la vista de un equipo. */
export const MS_VISTA_GUARDADA = 60_000;
const memoria = new WeakMap<
  D1Database,
  Map<string, { hasta: number; vista: VistaEquipoLider; armada: number }>
>();
function guardadas(db: D1Database) {
  let m = memoria.get(baseReal(db));
  if (!m) memoria.set(baseReal(db), (m = new Map()));
  return m;
}

/**
 * C-EQUIPO-SIN-N-MAS-1: olvida la vista guardada de un equipo (después de un cambio que el Gerente
 * hace él mismo, para que lo vea al instante).
 */
export function olvidarVistaEquipo(db: D1Database, equipoId: string) {
  memoria.get(baseReal(db))?.delete(equipoId);
  void borrarCompartida(equipoId);
}

/**
 * C-BASE-OCUPADA: el caché compartido de la plataforma (el mismo de todas las copias del servidor en
 * un centro de datos). Es interno: la dirección inventada nunca sale a internet. Sin caché (pruebas,
 * Node) o si falla, se sigue como antes con la memoria de cada copia.
 */
type CacheCompartido = {
  match(k: string): Promise<Response | undefined>;
  put(k: string, r: Response): Promise<void>;
  delete(k: string): Promise<boolean>;
};
const cacheCompartido = () =>
  (globalThis as { caches?: { default?: CacheCompartido } }).caches?.default ?? null;
const llaveCompartida = (equipoId: string) =>
  `https://vista-equipo.divoox.interno/v1/${encodeURIComponent(equipoId)}`;
async function leerCompartida(
  equipoId: string,
): Promise<{ vista: VistaEquipoLider; armada: number } | null> {
  try {
    const r = await cacheCompartido()?.match(llaveCompartida(equipoId));
    if (!r) return null;
    const d = (await r.json()) as { vista?: VistaEquipoLider; armada?: number };
    return d.vista && typeof d.armada === 'number' ? { vista: d.vista, armada: d.armada } : null;
  } catch {
    return null;
  }
}
async function guardarCompartida(equipoId: string, vista: VistaEquipoLider, armada: number) {
  try {
    await cacheCompartido()?.put(
      llaveCompartida(equipoId),
      new Response(JSON.stringify({ vista, armada }), {
        headers: {
          'content-type': 'application/json',
          // Dura lo que sirve la vista vieja con la base saturada; «fresca» lo decide `armada`.
          'cache-control': `max-age=${MS_VISTA_VIEJA_SIRVE / 1000}`,
        },
      }),
    );
  } catch (e) {
    console.warn('equipo: no se pudo compartir la vista', String(e));
  }
}
async function borrarCompartida(equipoId: string) {
  try {
    await cacheCompartido()?.delete(llaveCompartida(equipoId));
  } catch {
    // Sin caché compartido no hay nada que borrar.
  }
}

/** Olvida todas las vistas guardadas de una base (lo usan las pruebas). */
export function olvidarVistasEquipo(db: D1Database) {
  memoria.delete(baseReal(db));
}

type EquipoLeido = NonNullable<Awaited<ReturnType<typeof equipoDe>>>;

/** C-EQUIPO-GRANDE-SE-BUSCA: cuántas personas devuelve una búsqueda (cada una lleva su luz). */
export const TOPE_BUSQUEDA_EQUIPO = 30;

/** Toda la gente del equipo (?1), una vez cada una. */
const GENTE = `SELECT usuario_id AS id FROM miembros_equipo WHERE equipo_id = ?1
         UNION SELECT p.usuario_id FROM pedidos_linea p
          WHERE p.equipo_id = ?1 AND p.estado = 'pendiente'
            AND NOT EXISTS (SELECT 1 FROM miembros_equipo x WHERE x.usuario_id = p.usuario_id)`;

/** Lo que se acepta en una búsqueda (el panel y Driver). */
export const zBusquedaEquipo = z
  .object({
    texto: z.string().trim().min(LETRAS_PARA_BUSCAR).max(MAX_LETRAS_BUSQUEDA),
    equipo: z.string().min(1).max(64).optional(),
  })
  .strict();

/** Deja pasar solo a algunos: el Gerente de Operaciones ve a los de su tipo de vehículo. */
type Filtrar = (ids: string[]) => Promise<string[]>;

/**
 * C-EQUIPO-GRANDE-SE-BUSCA (31 dic 2026, caso C-28 de Valencia) — todos los países. Busca por nombre o
 * placa en TODO el equipo, no solo en las personas que trae la vista. Primero una lectura liviana
 * (nombre y placas) y después la luz, solo de quienes coinciden: nunca la de todo el equipo.
 */
export async function buscarEnEquipo(
  db: D1Database,
  liderId: string,
  texto: string,
  env?: Env,
  { pedido, zonaId, permitidas }: { pedido?: string; zonaId?: string; permitidas?: Filtrar } = {},
): Promise<HallazgoEquipo<PersonaEquipo>> {
  const nadie = { personas: [], hayMas: false };
  const e = await equipoPedido(db, liderId, pedido, zonaId);
  if (!e) return nadie;
  const { results } = await db
    .prepare(
      `WITH gente AS (${GENTE})
       SELECT u.id, u.nombre,
         (SELECT GROUP_CONCAT(v.placa, ' ') FROM vehiculos v
           WHERE v.conductor_id = u.id AND v.estado NOT IN ('retirado', 'rechazado')) AS placas
         FROM gente g JOIN usuarios u ON u.id = g.id
         LEFT JOIN repartidores d ON d.usuario_id = g.id
        WHERE u.id <> ?2 ORDER BY COALESCE(d.conectado, 0) DESC, u.nombre`,
    )
    .bind(e.id, liderId)
    .all<{ id: string; nombre: string; placas: string | null }>();
  let ids = results
    .filter((r) => coincideEnEquipo(texto, r.nombre, r.placas ?? ''))
    .map((r) => r.id);
  if (ids.length && permitidas) ids = await permitidas(ids);
  if (!ids.length) return nadie;
  const { personas } = await personasDelEquipo(
    db,
    liderId,
    e,
    env,
    ids.slice(0, TOPE_BUSQUEDA_EQUIPO),
  );
  return { personas, hayMas: ids.length > TOPE_BUSQUEDA_EQUIPO };
}

/**
 * C-EQUIPO-GRANDE-SE-BUSCA: lo que se puede contar de TODO el equipo sin armar la luz de cada persona.
 * «Pueden trabajar» y «les falta» necesitan la luz: siguen siendo de las personas de la vista.
 */
export async function contadoresDeTodos(
  db: D1Database,
  equipoId: string,
  liderId: string,
  permitidas?: Filtrar,
) {
  const { results } = await db
    .prepare(
      `WITH gente AS (${GENTE}),
       ops AS (
         SELECT o.conductor_id,
           SUM(o.estado_general = 'terminada') AS carreras,
           SUM(o.estado_general = 'terminada' AND o.actualizado_en > datetime('now', '-7 days')) AS carreras_7d,
           MAX(o.estado_general IN ('asignada', 'en_curso')) AS trabajando
           FROM operaciones o WHERE o.conductor_id IN (SELECT id FROM gente)
          GROUP BY o.conductor_id)
       SELECT g.id, COALESCE(ops.carreras, 0) AS carreras, COALESCE(ops.carreras_7d, 0) > 0 AS activo,
         COALESCE(ops.trabajando, 0) AS trabajando,
         EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = g.id AND h.estado = 'aprobada') AS aprobado,
         (EXISTS (SELECT 1 FROM referidos_conductor rc WHERE rc.invitado_id = g.id AND rc.equipo_id = ?1)
          OR EXISTS (SELECT 1 FROM pedidos_linea pl WHERE pl.usuario_id = g.id AND pl.equipo_id = ?1)) AS directo
         FROM gente g JOIN usuarios u ON u.id = g.id
         LEFT JOIN ops ON ops.conductor_id = g.id
        WHERE g.id <> ?2`,
    )
    .bind(equipoId, liderId)
    .all<{
      id: string;
      carreras: number;
      activo: number;
      trabajando: number;
      aprobado: number;
      directo: number;
    }>();
  const pasan = permitidas ? new Set(await permitidas(results.map((r) => r.id))) : null;
  const gente = pasan ? results.filter((r) => pasan.has(r.id)) : results;
  const suma = (f: (r: (typeof gente)[number]) => number) => gente.reduce((n, r) => n + f(r), 0);
  return {
    registrados: gente.length,
    aprobados: suma((r) => Number(r.aprobado)),
    trabajando: suma((r) => Number(r.trabajando)),
    directos: suma((r) => Number(r.directo)),
    activos: suma((r) => Number(r.activo)),
    carreras: suma((r) => Number(r.carreras)),
  };
}

async function armarVista(
  db: D1Database,
  liderId: string,
  e: EquipoLeido,
  env?: Env,
): Promise<VistaEquipoLider> {
  const { personas, parcial } = await personasDelEquipo(db, liderId, e, env);
  return {
    id: e.id,
    nombre: e.nombre,
    codigo: e.codigo,
    zonaId: e.zona_id,
    ciudad: String(e.ciudad ?? e.zona_id),
    linea: Number(e.linea) === 1,
    contadores: {
      ...contarEquipo(personas),
      ...(parcial ? await contadoresDeTodos(db, e.id, liderId) : {}),
    },
    personas,
    parcial,
    // C-MIS-COMERCIOS: los comercios de su equipo, con su estado y lo que les falta.
    comercios: await comerciosDelEquipo(db, e.id),
    // C-CLIENTES-GERENTE-OFICIAL: sus clientes, si es el oficial de su ciudad o ya tiene alguno.
    ...(await clientesSiAplica(db, liderId, e.zona_id)),
  };
}

/** Las personas del equipo con su luz: las primeras de la vista o, con `ids`, solo esas. */
async function personasDelEquipo(
  db: D1Database,
  liderId: string,
  e: EquipoLeido,
  env?: Env,
  ids?: string[],
): Promise<{ personas: PersonaEquipo[]; parcial: boolean }> {
  const { results: leidas } = await db
    .prepare(
      `WITH gente AS (
         -- C-EQUIPO-GRANDE-SE-BUSCA: con ids, solo esas personas.
         SELECT * FROM (
         SELECT m.usuario_id AS id, 'miembro' AS estado, m.creado_en AS desde FROM miembros_equipo m
          WHERE m.equipo_id = ?1
         UNION ALL
         -- C-EQUIPO-SIN-ACEPTAR (1 dic 2026, Richard): quien entró con el código ES del equipo al
         -- instante; una solicitud vieja que quedara «pendiente» se muestra como miembro, nunca «por aceptar».
         SELECT p.usuario_id, 'miembro', p.creado_en FROM pedidos_linea p
          WHERE p.equipo_id = ?1 AND p.estado = 'pendiente'
            AND NOT EXISTS (SELECT 1 FROM miembros_equipo x WHERE x.usuario_id = p.usuario_id))
          WHERE ?4 IS NULL OR id IN (SELECT value FROM json_each(?4))),
       -- C-EQUIPO-SIN-N-MAS-1: las carreras de todo el equipo en UNA lectura agrupada, no una por persona.
       ops AS (
         SELECT o.conductor_id,
           SUM(o.estado_general = 'terminada') AS carreras,
           SUM(o.estado_general = 'terminada' AND o.actualizado_en > datetime('now', '-7 days')) AS carreras_7d,
           MAX(o.estado_general IN ('asignada', 'en_curso')) AS trabajando
           FROM operaciones o WHERE o.conductor_id IN (SELECT id FROM gente)
          GROUP BY o.conductor_id)
       -- «Se registró el …» es el día que creó su cuenta, no el día que entró al equipo (alguien
       -- asignado desde su ficha días después seguía con la fecha de la asignación).
       SELECT g.id, g.estado, u.creado_en AS desde, u.nombre, u.telefono_canonico AS tel,
         d.ubicacion_en AS visto,
         -- C-EQUIPO-CONTACTAR: su ubicación solo si es reciente y en la ciudad del equipo (se decide abajo
         -- con «conectado» y «trabajando»; si no aplica, ni se manda).
         CASE WHEN d.zona_id = ?3 AND d.lat IS NOT NULL AND d.lng IS NOT NULL
                AND d.ubicacion_en > datetime('now', '-15 minutes')
           THEN d.lat || ',' || d.lng END AS donde,
         -- C-GERENTE-VE-CON-PERMISO: solo cuenta el permiso dado a ESTE equipo.
         EXISTS (SELECT 1 FROM permisos_ubicacion_equipo p WHERE p.conductor_id = g.id
            AND p.equipo_id = ?1 AND p.permitido = 1) AS permite,
         (SELECT v.tipo || '|' || v.placa || '|' || v.marca || '|' || v.modelo FROM vehiculos v
           WHERE v.conductor_id = g.id AND v.estado NOT IN ('retirado', 'rechazado')
           ORDER BY (v.estado = 'aprobado') DESC, v.creado_en DESC LIMIT 1) AS vehiculo,
         EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = g.id AND h.estado = 'aprobada') AS aprobado,
         COALESCE(ops.carreras, 0) AS carreras,
         COALESCE(ops.carreras_7d, 0) AS carreras_7d,
         -- C-FICHA-FALTA: en una carrera ahora mismo, y si entró con el código del Gerente.
         COALESCE(ops.trabajando, 0) AS trabajando,
         (EXISTS (SELECT 1 FROM referidos_conductor rc WHERE rc.invitado_id = g.id AND rc.equipo_id = ?1)
          OR EXISTS (SELECT 1 FROM pedidos_linea pl WHERE pl.usuario_id = g.id AND pl.equipo_id = ?1)) AS directo
         FROM gente g JOIN usuarios u ON u.id = g.id
         LEFT JOIN repartidores d ON d.usuario_id = g.id
         LEFT JOIN ops ON ops.conductor_id = g.id
        WHERE g.id <> ?2
        -- Los conectados entran siempre; una de más dice que la lista no está completa.
        ORDER BY COALESCE(d.conectado, 0) DESC, g.desde DESC LIMIT ${TOPE_PERSONAS_EQUIPO + 1}`,
    )
    .bind(e.id, liderId, e.zona_id, ids ? JSON.stringify(ids) : null)
    .all<{
      id: string;
      estado: 'miembro' | 'solicitud';
      desde: string;
      nombre: string;
      tel: string | null;
      visto: string | null;
      donde: string | null;
      permite: number;
      vehiculo: string | null;
      aprobado: number;
      carreras: number;
      carreras_7d: number;
      trabajando: number;
      directo: number;
    }>();
  const parcial = leidas.length > TOPE_PERSONAS_EQUIPO;
  const results = leidas.slice(0, TOPE_PERSONAS_EQUIPO);
  // La luz de cada uno: la MISMA barra del superadmin y del reparto. C-EQUIPO-SIN-N-MAS-1: todas a la
  // vez sobre una base que junta cada paso de las 133 barras en UNA tanda (antes, unas 1.700 consultas
  // sueltas por vista).
  const juntas = agrupador(db);
  const lista = await Promise.all(results.map((r) => barraActivacion(juntas, r.id, env)));
  const barras = new Map(results.map((r, i) => [r.id, lista.at(i)!] as const));
  const personas: PersonaEquipo[] = results.map((r) => {
    const b = barras.get(r.id)!;
    const tel = String(r.tel ?? '').replace(/\D/g, '');
    return {
      id: r.id,
      nombre: String(r.nombre),
      telefono: tel.length >= 8 ? `+${tel}` : null,
      estado: r.estado,
      desde: r.desde,
      aprobado: Number(r.aprobado) === 1,
      conectado: b.recibiendo,
      vistoEn: r.visto ?? null,
      vehiculo: vehiculoDe(r.vehiculo),
      // C-EQUIPO-CONTACTAR: la ubicación solo de quien está conectado y libre (en viaje: «en viaje»).
      ubicacion: ubicacionVisible(
        b.recibiendo,
        Number(r.trabajando) === 1,
        r.donde,
        Number(r.permite) === 1,
      ),
      comparteUbicacion: Number(r.permite) === 1,
      trabajando: Number(r.trabajando) === 1,
      directo: Number(r.directo) === 1,
      puede: b.listo,
      enEspera: Boolean(b.enEspera),
      // C-FICHA-FALTA: con la falta detallada que ve el conductor en Driver (la ficha la usa).
      faltan: faltanDeBarra(b).map((f) => {
        const falta = b.pasos.find((x) => x.clave === f.clave)?.falta;
        return falta ? { ...f, falta } : f;
      }),
      hechos: b.hechos,
      total: b.total,
      carreras: Number(r.carreras),
      activo: Number(r.carreras_7d) > 0,
    };
  });
  return { personas, parcial };
}

/**
 * Los clientes del Gerente, solo si es el Gerente de su ciudad o ya tiene alguno anotado.
 * C-GERENTE-OFICIAL-LEE-GERENTES (14 dic 2026, Gerencia): «el de su ciudad» es el ÚNICO Gerente activo
 * de la zona en `gerentes_zona` o, si hay varios, el marcado como oficial (`gerenteDeLaZona`). Antes
 * se miraba solo la marca de `config`, que solo existe cuando hay varios: José, único Gerente de
 * Valencia, no veía «Clientes de tu ciudad» mientras no tuviera clientes.
 */
async function clientesSiAplica(
  db: D1Database,
  liderId: string,
  zonaId: string,
): Promise<{ clientes?: ClientesDelGerente }> {
  const clientes = await clientesDelGerente(db, liderId);
  if (clientes.total || (await gerenteDeLaZona(db, zonaId))?.usuarioId === liderId)
    return { clientes };
  return {};
}

/** C-EQUIPO-CONTACTAR: «carro|ABC123|Toyota|Corolla» → el vehículo (o null). */
function vehiculoDe(x: string | null): PersonaEquipo['vehiculo'] {
  if (!x) return null;
  const [tipo = '', placa = '', marca = '', modelo = ''] = x.split('|');
  return { tipo, placa: placa.toUpperCase(), marca, modelo };
}

/** C-EQUIPO-CONTACTAR: «10.5,-71.6» → la ubicación (o null). */
function ubicacionDe(x: string | null): PersonaEquipo['ubicacion'] {
  if (!x) return null;
  const [lat, lng] = x.split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat: lat!, lng: lng! } : null;
}

/** C-EQUIPO-CONTACTAR: cada cuánto se le puede pedir a la misma persona que se conecte. */
export const MINUTOS_ENTRE_PEDIDOS_CONEXION = 30;

/**
 * C-EQUIPO-CONTACTAR (6 dic 2026, Richard: a Yusbaldo lo llaman pidiendo carros y no sabe cómo contactar a
 * su gente) — todos los países. El Gerente le pide a un miembro DESCONECTADO de SU equipo que se conecte:
 * le llega un aviso «Hay una carrera esperando cerca de ti, conéctate». Solo su propio equipo (si no, 404),
 * nunca a quien ya está conectado (409) y una vez cada 30 minutos a la misma persona (429), para que el
 * aviso nunca se vuelva ruido.
 */
export async function pedirQueSeConecte(
  env: Env,
  db: D1Database,
  liderId: string,
  miembroId: string,
): Promise<{ ok: true }> {
  const e = await equipoDe(db, liderId);
  if (!e) throw new ErrorDatos('Solo un Gerente de Zona puede pedir esto.', undefined, 403);
  const m = await db
    .prepare(
      `SELECT u.id,
         COALESCE((SELECT d.conectado FROM repartidores d WHERE d.usuario_id = u.id), 0) AS conectado,
         EXISTS (SELECT 1 FROM avisos_enviados a WHERE a.usuario_id = u.id AND a.tipo = 'pedir_conexion'
            AND a.creado_en > datetime('now', ?3)) AS reciente
         FROM usuarios u
        WHERE u.id = ?1 AND u.id <> ?4
          AND (EXISTS (SELECT 1 FROM miembros_equipo x WHERE x.usuario_id = u.id AND x.equipo_id = ?2)
            OR EXISTS (SELECT 1 FROM pedidos_linea p WHERE p.usuario_id = u.id AND p.equipo_id = ?2
                         AND p.estado = 'pendiente'))`,
    )
    .bind(miembroId, e.id, `-${MINUTOS_ENTRE_PEDIDOS_CONEXION} minutes`, liderId)
    .first<{ id: string; conectado: number; reciente: number }>();
  if (!m) throw new ErrorDatos('Esa persona no está en tu equipo.', undefined, 404);
  if (Number(m.conectado) === 1) throw new ErrorDatos('Ya está conectado.', undefined, 409);
  if (Number(m.reciente) === 1)
    throw new ErrorDatos(
      `Ya se lo pediste hace poco. Puedes volver a pedírselo en ${MINUTOS_ENTRE_PEDIDOS_CONEXION} minutos.`,
      undefined,
      429,
    );
  await notificar(env, db, { id: m.id, app: 'repartidor' }, (i) => ({
    titulo: i === 'es' ? 'Hay una carrera esperando cerca de ti' : 'A trip is waiting near you',
    cuerpo:
      i === 'es'
        ? `Conéctate en Divoox Driver. Te lo pide tu Gerente de Zona, del equipo «${e.nombre}».`
        : `Go online in Divoox Driver. Your Zone Manager from the “${e.nombre}” team is asking.`,
    datos: { tipo: 'pedir_conexion' },
  }));
  return { ok: true };
}

/**
 * C-EQUIPO-CONTACTAR: la ubicación que ve el Gerente. Solo de quien está conectado y libre; en viaje o
 * desconectado, nunca (la consulta ya la deja en null si no es reciente o es de otra ciudad).
 */
export function ubicacionVisible(
  conectado: boolean,
  enViaje: boolean,
  donde: string | null,
  permitido: boolean,
): PersonaEquipo['ubicacion'] {
  return permitido && conectado && !enViaje ? ubicacionDe(donde) : null;
}

export function contarEquipo(personas: PersonaEquipo[]) {
  const cuantos = (f: (p: PersonaEquipo) => boolean) => personas.filter(f).length;
  return {
    registrados: personas.length,
    aprobados: cuantos((p) => p.aprobado),
    listos: cuantos((p) => p.puede),
    conectados: cuantos((p) => p.conectado),
    trabajando: cuantos((p) => p.trabajando),
    directos: cuantos((p) => p.directo),
    lesFalta: cuantos((p) => !p.puede),
    solicitudes: cuantos((p) => p.estado === 'solicitud'),
    activos: cuantos((p) => p.activo),
    carreras: personas.reduce((s, p) => s + p.carreras, 0),
  };
}
