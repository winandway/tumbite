import {
  type AcuerdoDeCamion,
  CARROCERIAS_CAMION,
  type CamionPublico,
  type ConfigCamiones,
  type EstadoAcuerdo,
  PAISES_CAMIONES,
  type PasoCamion,
  SERVICIO_CAMIONES,
  capacidadDeCamion,
  capacidadKgDeCamion,
  configCamiones,
  nombreDeCamion,
  primerNombre,
} from '@tumbite/compartido';
import { SQL_CONECTADO_REAL } from '../conectadosReales';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { estadoServicioEnZona } from '../rutas/servicios';
import { ErrorDatos } from '../validar';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela, visible desde
 * cualquier país. Lo que comparten las rutas del cliente, del conductor y del equipo: la
 * configuración, el directorio de una ciudad y la forma en que viaja un acuerdo a las apps.
 * Plano: docs/PLANO-CAMIONES-CLASIFICADOS.md.
 */
export const CLAVE_CONFIG = 'camiones';

export type Idioma = 'es' | 'en';

export async function leerConfig(db: D1Database): Promise<ConfigCamiones> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  let guardada: unknown = null;
  try {
    guardada = f ? JSON.parse(f.valor) : null;
  } catch (e) {
    // Una configuración ilegible no apaga el servicio: vale la de fábrica y queda dicho.
    console.error('camiones: configuración ilegible, se usa la de fábrica', String(e));
  }
  return configCamiones(guardada);
}

export type Zona = {
  id: string;
  nombre: string;
  pais: string;
  moneda: string;
  zonaHoraria: string;
};

export async function zonaDe(db: D1Database, id: string): Promise<Zona | null> {
  return db
    .prepare(
      'SELECT id, nombre, pais, moneda, zona_horaria AS zonaHoraria FROM zonas WHERE id = ? AND activa = 1',
    )
    .bind(id)
    .first<Zona>();
}

/**
 * ¿Camiones está abierto en esa ciudad para esa persona? (El interruptor de Países y servicios.)
 * Fuera de los países del servicio siempre está cerrado, diga lo que diga la fila de la ciudad.
 */
export async function abiertoEn(db: D1Database, zonaId: string, usuarioId: string | null) {
  const zona = await db
    .prepare('SELECT pais FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ pais: string }>();
  if (!zona || !PAISES_CAMIONES.includes(zona.pais)) return false;
  return (await estadoServicioEnZona(db, SERVICIO_CAMIONES, zonaId, usuarioId)) === 'disponible';
}

/** Lo mismo, y si no lo está responde con su mensaje. */
export async function exigirAbierto(db: D1Database, zonaId: string, usuarioId: string | null) {
  if (!(await abiertoEn(db, zonaId, usuarioId)))
    throw new ErrorDatos('Camiones no está disponible en esa ciudad.', undefined, 409);
}

/** El día de hoy (AAAA-MM-DD) y la hora (0 a 23) en la ciudad. */
export function relojDe(zonaHoraria: string, ahora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora);
  const de = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  return { hoy: `${de('year')}-${de('month')}-${de('day')}`, hora: Number(de('hour')) };
}

/**
 * Los kilos que lleva el vehículo `v` con su ficha `f` (LEFT JOIN camiones_fichas): los que declaró el
 * conductor o los de su carrocería, los mismos de `capacidadKgDeCamion`.
 */
export const SQL_CAPACIDAD_KG = `(CASE WHEN COALESCE(f.capacidad_kg, 0) > 0 THEN f.capacidad_kg ELSE CASE v.carroceria ${CARROCERIAS_CAMION.map(
  (c) => `WHEN '${c}' THEN ${capacidadKgDeCamion(c, 0)}`,
).join(' ')} ELSE 0 END END)`;

/**
 * Condición SQL: ninguno de los dos bloqueó al otro (C-MODERACION, `bloqueos_usuario`). `a` y `b` son
 * columnas o parámetros numerados (`?1`), nunca un valor suelto.
 */
export const sqlSinBloqueo = (
  a: string,
  b: string,
) => `NOT EXISTS (SELECT 1 FROM bloqueos_usuario bq
   WHERE (bq.usuario_id = ${a} AND bq.bloqueado_id = ${b}) OR (bq.usuario_id = ${b} AND bq.bloqueado_id = ${a}))`;

/** Condición SQL: el mensaje de `alias` (camiones_mensajes) no lo ocultó el equipo desde «Reportes». */
export const sqlMensajeALaVista = (alias: string) =>
  `NOT EXISTS (SELECT 1 FROM contenido_oculto oc WHERE oc.tipo = 'mensaje_camion' AND oc.ref = ${alias}.id)`;

const LISTA_CARROCERIAS = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');

/**
 * La calificación que ya se puede ver de un conductor: a ciegas, solo cuentan las que el otro lado ya
 * contestó o las que cumplieron los días de espera (`?dias` va como «-14 days»).
 */
const SQL_ESTRELLAS = (dias: string) => `(SELECT AVG(q.estrellas) FROM camiones_calificaciones q
   WHERE q.para_id = u.id AND q.de = 'cliente'
     AND (q.creado_en < datetime('now', ${dias})
       OR EXISTS (SELECT 1 FROM camiones_calificaciones o WHERE o.acuerdo_id = q.acuerdo_id AND o.de = 'conductor')))`;

type FilaCamion = {
  id: string;
  conductorId: string;
  carroceria: string;
  marca: string;
  modelo: string;
  nombre: string;
  capacidadKg: number | null;
  foto: string | null;
  nota: string | null;
  oculta: number;
  conectado: number;
  estrellas: number | null;
  viajes: number;
  ciudad: string;
  zonaId: string;
  actualizado: string | null;
};

const SQL_CAMION = (
  dias: string,
) => `SELECT v.id, u.id AS conductorId, v.carroceria, v.marca, v.modelo, u.nombre,
        f.capacidad_kg AS capacidadKg, f.foto, f.nota, f.actualizado_en AS actualizado,
        EXISTS (SELECT 1 FROM contenido_oculto oc WHERE oc.tipo = 'ficha_camion' AND oc.ref = v.id) AS oculta,
        CASE WHEN ${SQL_CONECTADO_REAL} THEN 1 ELSE 0 END AS conectado,
        ${SQL_ESTRELLAS(dias)} AS estrellas,
        (SELECT COUNT(*) FROM camiones_acuerdos a WHERE a.conductor_id = u.id
           AND a.estado = 'aceptado' AND a.paso IN ('entregado', 'pagado')) AS viajes,
        z.nombre AS ciudad, z.id AS zonaId
   FROM vehiculos v
   JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
   JOIN repartidores d ON d.usuario_id = u.id
   JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
   JOIN zonas z ON z.id = d.zona_id
   LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
  WHERE v.tipo = 'carro' AND v.estado = 'aprobado' AND v.carroceria IN (${LISTA_CARROCERIAS})
    AND COALESCE(f.visible, 1) = 1`;

function aPublico(r: FilaCamion, idioma: Idioma): CamionPublico {
  return {
    id: r.id,
    nombre: nombreDeCamion(r.carroceria, idioma),
    carroceria: r.carroceria,
    capacidad: capacidadDeCamion(r.carroceria, r.capacidadKg, idioma),
    ciudad: r.ciudad,
    zonaId: r.zonaId,
    conectado: r.conectado === 1,
    // La dirección cambia cuando el conductor cambia la foto, así el celular no muestra la vieja.
    // Si el equipo ocultó el aviso (lo reportaron), el camión sigue saliendo, sin su nota ni su foto.
    foto:
      r.foto && !r.oculta
        ? `/datos/camiones/${r.id}/foto?v=${encodeURIComponent(r.actualizado ?? '')}`
        : '',
    conductor: primerNombre(r.nombre),
    nota: r.oculta ? '' : (r.nota ?? ''),
    // Solo entran al directorio los aprobados: conductor (identidad), documentos y vehículo.
    verificado: true,
    estrellas: r.estrellas === null ? null : Math.round(Number(r.estrellas) * 10) / 10,
    viajes: Number(r.viajes),
  };
}

const dias = (cfg: ConfigCamiones) => `'-${cfg.calificacionDiasCiega} days'`;

/**
 * Los camiones registrados de una ciudad: primero los conectados. Se ven siempre, conectados o no; a
 * `yo` no le salen los de un conductor con quien hay un bloqueo, en cualquier sentido.
 */
export async function camionesDeLaZona(
  db: D1Database,
  zonaId: string,
  cfg: ConfigCamiones,
  idioma: Idioma,
  yo: string | null,
): Promise<CamionPublico[]> {
  const { results } = await db
    .prepare(
      `${SQL_CAMION(dias(cfg))} AND d.zona_id = ?1 AND ${sqlSinBloqueo('u.id', '?2')}
        ORDER BY conectado DESC, v.creado_en LIMIT 120`,
    )
    .bind(zonaId, yo ?? '')
    .all<FilaCamion>();
  return results.map((r) => aPublico(r, idioma));
}

/** Un camión del directorio, con el id de su conductor. Con un bloqueo entre él y `yo`, no existe. */
export async function camionPorId(
  db: D1Database,
  vehiculoId: string,
  cfg: ConfigCamiones,
  idioma: Idioma,
  yo: string | null,
): Promise<{ camion: CamionPublico; conductorId: string } | null> {
  const r = await db
    .prepare(`${SQL_CAMION(dias(cfg))} AND v.id = ?1 AND ${sqlSinBloqueo('u.id', '?2')} LIMIT 1`)
    .bind(vehiculoId, yo ?? '')
    .first<FilaCamion>();
  return r ? { camion: aPublico(r, idioma), conductorId: r.conductorId } : null;
}

/** Varios camiones de una vez (las respuestas de una carga), en una sola consulta. */
export async function camionesPorIds(
  db: D1Database,
  ids: readonly string[],
  cfg: ConfigCamiones,
  idioma: Idioma,
): Promise<Map<string, CamionPublico>> {
  if (!ids.length) return new Map();
  const { results } = await db
    .prepare(`${SQL_CAMION(dias(cfg))} AND v.id IN (SELECT value FROM json_each(?)) LIMIT 120`)
    .bind(JSON.stringify([...new Set(ids)].slice(0, 120)))
    .all<FilaCamion>();
  return new Map(results.map((r) => [r.id, aPublico(r, idioma)]));
}

/**
 * Un camión de ese conductor que hoy sale en el directorio (aprobado y a la vista): el que se pide con
 * `vehiculoId` o, si no se pide ninguno, el primero que registró. Con `pesoKg`, solo uno que pueda con él.
 */
export async function camionDelConductor(
  db: D1Database,
  conductorId: string,
  cfg: ConfigCamiones,
  idioma: Idioma,
  vehiculoId: string | null = null,
  pesoKg: number | null = null,
): Promise<CamionPublico | null> {
  const r = await db
    .prepare(
      `${SQL_CAMION(dias(cfg))} AND u.id = ?1 AND (?2 IS NULL OR v.id = ?2)
          AND (?3 IS NULL OR ${SQL_CAPACIDAD_KG} >= ?3) ORDER BY v.creado_en LIMIT 1`,
    )
    .bind(conductorId, vehiculoId, pesoKg)
    .first<FilaCamion>();
  return r ? aPublico(r, idioma) : null;
}

export type FilaAcuerdo = {
  id: string;
  carga_id: string;
  cliente_id: string;
  conductor_id: string;
  vehiculo_id: string;
  zona_id: string;
  zona_entrega_id: string | null;
  carroceria: string;
  que_lleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  precio: number;
  moneda: string;
  pais: string;
  adelanto: number;
  estado: EstadoAcuerdo;
  cambio_precio: number | null;
  cambio_nota: string;
  paso: PasoCamion | null;
  aceptado_en: string | null;
  recogida_en: string | null;
  en_viaje_en: string | null;
  entregado_en: string | null;
  pago_avisado_en: string | null;
  pagado_en: string | null;
  foto_recogida: string;
  comision_prevista: number;
  comision_cobrada: number;
  comision_estado: 'sin_cobro' | 'cobrada' | 'pendiente';
  creado_en: string;
  cliente?: string;
  conductor?: string;
};

export const SQL_ACUERDO = `SELECT a.*, cl.nombre AS cliente, co.nombre AS conductor
   FROM camiones_acuerdos a
   JOIN usuarios cl ON cl.id = a.cliente_id
   JOIN usuarios co ON co.id = a.conductor_id`;

/** Condición SQL sobre `a`: una propuesta entre dos con un bloqueo no se ve; un flete contratado, sí. */
export const SQL_ACUERDO_A_LA_VISTA = `(a.paso IS NOT NULL OR ${sqlSinBloqueo('a.cliente_id', 'a.conductor_id')})`;

/** El acuerdo como lo ven los dos: nombres de pila, nunca un celular ni un apellido. */
export function acuerdoPublico(a: FilaAcuerdo, idioma: Idioma): AcuerdoDeCamion {
  const pasos: Partial<Record<PasoCamion, string>> = {};
  if (a.aceptado_en) pasos.contratado = a.aceptado_en;
  if (a.recogida_en) pasos.recogida = a.recogida_en;
  if (a.en_viaje_en) pasos.en_viaje = a.en_viaje_en;
  if (a.entregado_en) pasos.entregado = a.entregado_en;
  if (a.pagado_en) pasos.pagado = a.pagado_en;
  return {
    id: a.id,
    cargaId: a.carga_id,
    estado: a.estado,
    queLleva: a.que_lleva,
    recoger: a.recoger,
    entregar: a.entregar,
    dia: a.dia,
    precio: a.precio,
    moneda: a.moneda,
    adelanto: a.adelanto,
    paso: a.paso,
    pasos,
    pagoAvisado: Boolean(a.pago_avisado_en) && !a.pagado_en,
    fotoRecogida: a.foto_recogida ? `/datos/camiones/acuerdos/${a.id}/foto-recogida` : '',
    conductor: primerNombre(a.conductor),
    cliente: primerNombre(a.cliente),
    camion: nombreDeCamion(a.carroceria, idioma),
  };
}

export async function acuerdoPorId(db: D1Database, id: string): Promise<FilaAcuerdo | null> {
  return db.prepare(`${SQL_ACUERDO} WHERE a.id = ?`).bind(id).first<FilaAcuerdo>();
}

/**
 * El acuerdo vivo (propuesto, con cambio pedido o aceptado) de un hilo: el más reciente. Con un bloqueo
 * entre los dos no se ve una propuesta; lo ya contratado sigue su curso.
 */
export async function acuerdoDelHilo(
  db: D1Database,
  cargaId: string,
  conductorId: string,
): Promise<FilaAcuerdo | null> {
  return db
    .prepare(
      `${SQL_ACUERDO} WHERE a.carga_id = ? AND a.conductor_id = ?
         AND a.estado IN ('propuesto', 'cambio_pedido', 'aceptado', 'cancelado')
         AND ${SQL_ACUERDO_A_LA_VISTA}
       ORDER BY a.creado_en DESC, a.rowid DESC LIMIT 1`,
    )
    .bind(cargaId, conductorId)
    .first<FilaAcuerdo>();
}

/** El idioma en que pidió la app: el mismo criterio de todo el servidor (inglés si no dice español). */
export const idiomaDe = (c: { req: { header: (n: string) => string | undefined } }): Idioma =>
  idiomaDeLaPeticion((n) => c.req.header(n));
