import { type ComercioEquipo, comerciosDelEquipo } from './comerciosEquipo';
import { barraActivacion } from './activacion';
import { type ClientesDelGerente, clientesDelGerente } from './clientesGerente';
import { gerenteOficialDe } from './equipoAutomatico';
import type { Env } from './env';
import { faltanDeBarra } from './kycSimple';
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
  /** C-MIS-COMERCIOS: los comercios del equipo. */
  comercios: ComercioEquipo[];
  /**
   * C-CLIENTES-GERENTE-OFICIAL: los clientes que llegaron sin código a su ciudad, solo si es el Gerente
   * oficial (o ya tiene alguno anotado). Sin dinero: solo para ayudarles.
   */
  clientes?: ClientesDelGerente;
};

/** El equipo activo del que es líder (uno por líder). */
export async function equipoDe(db: D1Database, liderId: string) {
  return db
    .prepare(
      `SELECT e.id, e.nombre, e.codigo, e.zona_id, (SELECT nombre FROM zonas WHERE id = e.zona_id) AS ciudad,
         EXISTS (SELECT 1 FROM lineas l WHERE l.equipo_id = e.id) AS linea
         FROM equipos e WHERE e.lider_id = ? AND e.activo = 1 ORDER BY e.creado_en LIMIT 1`,
    )
    .bind(liderId)
    .first<{
      id: string;
      nombre: string;
      codigo: string;
      zona_id: string;
      ciudad: string | null;
      linea: number;
    }>();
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
): Promise<VistaEquipoLider | null> {
  const e = await equipoDe(db, liderId);
  if (pedido && pedido !== e?.id)
    throw new ErrorDatos('Solo puedes ver a tu propio equipo.', undefined, 403);
  if (!e) return null;
  const { results } = await db
    .prepare(
      `WITH gente AS (
         SELECT m.usuario_id AS id, 'miembro' AS estado, m.creado_en AS desde FROM miembros_equipo m
          WHERE m.equipo_id = ?1
         UNION ALL
         -- C-EQUIPO-SIN-ACEPTAR (1 dic 2026, Richard): quien entró con el código ES del equipo al
         -- instante; una solicitud vieja que quedara «pendiente» se muestra como miembro, nunca «por aceptar».
         SELECT p.usuario_id, 'miembro', p.creado_en FROM pedidos_linea p
          WHERE p.equipo_id = ?1 AND p.estado = 'pendiente'
            AND NOT EXISTS (SELECT 1 FROM miembros_equipo x WHERE x.usuario_id = p.usuario_id))
       -- «Se registró el …» es el día que creó su cuenta, no el día que entró al equipo (alguien
       -- asignado desde su ficha días después seguía con la fecha de la asignación).
       SELECT g.id, g.estado, u.creado_en AS desde, u.nombre, u.telefono_canonico AS tel,
         (SELECT d.ubicacion_en FROM repartidores d WHERE d.usuario_id = g.id) AS visto,
         EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = g.id AND h.estado = 'aprobada') AS aprobado,
         (SELECT COUNT(*) FROM operaciones o WHERE o.conductor_id = g.id AND o.estado_general = 'terminada') AS carreras,
         (SELECT COUNT(*) FROM operaciones o WHERE o.conductor_id = g.id AND o.estado_general = 'terminada'
            AND o.actualizado_en > datetime('now', '-7 days')) AS carreras_7d,
         -- C-FICHA-FALTA: en una carrera ahora mismo, y si entró con el código del Gerente.
         EXISTS (SELECT 1 FROM operaciones o WHERE o.conductor_id = g.id
            AND o.estado_general IN ('asignada', 'en_curso')) AS trabajando,
         (EXISTS (SELECT 1 FROM referidos_conductor rc WHERE rc.invitado_id = g.id AND rc.equipo_id = ?1)
          OR EXISTS (SELECT 1 FROM pedidos_linea pl WHERE pl.usuario_id = g.id AND pl.equipo_id = ?1)) AS directo
         FROM gente g JOIN usuarios u ON u.id = g.id
        WHERE g.id <> ?2
        ORDER BY g.desde DESC LIMIT ${TOPE_PERSONAS_EQUIPO}`,
    )
    .bind(e.id, liderId)
    .all<{
      id: string;
      estado: 'miembro' | 'solicitud';
      desde: string;
      nombre: string;
      tel: string | null;
      visto: string | null;
      aprobado: number;
      carreras: number;
      carreras_7d: number;
      trabajando: number;
      directo: number;
    }>();
  // La luz de cada uno: la MISMA barra del superadmin y del reparto, de a diez a la vez.
  const barras = new Map<string, Awaited<ReturnType<typeof barraActivacion>>>();
  for (let i = 0; i < results.length; i += 10) {
    const lote = results.slice(i, i + 10);
    const b = await Promise.all(lote.map((r) => barraActivacion(db, r.id, env)));
    lote.forEach((r, j) => barras.set(r.id, b.at(j)!));
  }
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
  const cuantos = (f: (p: PersonaEquipo) => boolean) => personas.filter(f).length;
  return {
    id: e.id,
    nombre: e.nombre,
    codigo: e.codigo,
    zonaId: e.zona_id,
    ciudad: String(e.ciudad ?? e.zona_id),
    linea: Number(e.linea) === 1,
    contadores: {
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
    },
    personas,
    // C-MIS-COMERCIOS: los comercios de su equipo, con su estado y lo que les falta.
    comercios: await comerciosDelEquipo(db, e.id),
    // C-CLIENTES-GERENTE-OFICIAL: sus clientes, si es el oficial de su ciudad o ya tiene alguno.
    ...(await clientesSiAplica(db, liderId, e.zona_id)),
  };
}

/** Los clientes del Gerente, solo si es el oficial de su ciudad o ya tiene alguno anotado. */
async function clientesSiAplica(
  db: D1Database,
  liderId: string,
  zonaId: string,
): Promise<{ clientes?: ClientesDelGerente }> {
  const clientes = await clientesDelGerente(db, liderId);
  if (clientes.total || (await gerenteOficialDe(db, zonaId)) === liderId) return { clientes };
  return {};
}
