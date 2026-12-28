import {
  type AcuerdoDeCamion,
  type Encargados,
  CARROCERIAS_CAMION,
  type CamionPublico,
  DIAS_MAX_FLETE,
  esDia,
  type ConfigCamiones,
  type EstadoAcuerdo,
  type MomentoPago,
  PAISES_CAMIONES,
  type PasoCamion,
  type TipoDeCamion,
  carroceriasDeTipo,
  type ProblemaDeFlete,
  SERVICIO_CAMIONES,
  calificacionPublicada,
  capacidadDeCamion,
  capacidadKgDeCamion,
  type DocumentoDeFlete,
  type Mudanza,
  volumenDeCamion,
  configCamiones,
  nombreDeCamion,
  primerNombre,
} from '@tumbite/compartido';
import { SQL_CONECTADO_REAL } from '../conectadosReales';
import { exigirDireccionPermitida } from '../geobloqueo';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { estadoServicioEnZona } from '../rutas/servicios';
import { ErrorDatos } from '../validar';
import { sqlCamionALaVista, sqlMismoLado } from './lados';
import { SQL_FOTOS_PUBLICAS, clavesDe, idDeFoto } from './fotos';
import { acuerdoALaVista } from './lugarALaVista';

/**
 * C-GEOBLOQUEO-SANCIONES en Camiones: ni la recogida ni la entrega pueden quedar en un lugar sancionado,
 * por lo escrito o por el punto. Se mira al publicar, cambiar, repetir y abrir la carga, al contestarla,
 * al mandar el acuerdo y al aceptarlo.
 */
export function exigirRutaPermitida(r: {
  recoger: string;
  entregar: string;
  recogerLat?: number | null;
  recogerLng?: number | null;
  entregarLat?: number | null;
  entregarLng?: number | null;
}): void {
  exigirDireccionPermitida(
    { direccion: r.recoger, lat: r.recogerLat ?? undefined, lng: r.recogerLng ?? undefined },
    'recoger',
  );
  exigirDireccionPermitida(
    { direccion: r.entregar, lat: r.entregarLat ?? undefined, lng: r.entregarLng ?? undefined },
    'entregar',
  );
}

/**
 * Los lugares de la tarjeta de acuerdo. Si dicen lo mismo que la carga, valen con el punto que el cliente
 * marcó: «La Habana» también es un pueblo de Venezuela. Si el conductor los cambió, van sin punto.
 */
export function exigirRutaDelAcuerdo(
  a: { recoger: string; entregar: string },
  carga: Parameters<typeof exigirRutaPermitida>[0],
): void {
  exigirRutaPermitida({
    recoger: a.recoger,
    entregar: a.entregar,
    ...(a.recoger === carga.recoger
      ? { recogerLat: carga.recogerLat, recogerLng: carga.recogerLng }
      : {}),
    ...(a.entregar === carga.entregar
      ? { entregarLat: carga.entregarLat, entregarLng: carga.entregarLng }
      : {}),
  });
}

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
  lat: number;
  lng: number;
};

export async function zonaDe(db: D1Database, id: string): Promise<Zona | null> {
  return db
    .prepare(
      'SELECT id, nombre, pais, moneda, zona_horaria AS zonaHoraria, lat, lng FROM zonas WHERE id = ? AND activa = 1',
    )
    .bind(id)
    .first<Zona>();
}

/**
 * ¿Camiones está abierto en esa ciudad para esa persona? (El interruptor de Países y servicios.)
 * Fuera de los países del servicio siempre está cerrado, diga lo que diga la fila de la ciudad. Y una
 * ciudad del otro lado (de prueba o real) no existe para esa persona (C-CAMIONES-DOS-LADOS).
 */
export async function abiertoEn(db: D1Database, zonaId: string, usuarioId: string | null) {
  const zona = await db
    .prepare(`SELECT pais, ${sqlMismoLado('?1', '?2')} AS suLado FROM zonas WHERE id = ?1`)
    .bind(zonaId, usuarioId ?? '')
    .first<{ pais: string; suLado: number }>();
  if (!zona || !PAISES_CAMIONES.includes(zona.pais) || zona.suLado !== 1) return false;
  return (await estadoServicioEnZona(db, SERVICIO_CAMIONES, zonaId, usuarioId)) === 'disponible';
}

/** ¿Esa ciudad es del lado de esa cuenta (de prueba o real)? Sin mirar si Camiones está abierto ahí. */
export async function enSuLado(db: D1Database, zonaId: string, usuarioId: string | null) {
  const f = await db
    .prepare(`SELECT ${sqlMismoLado('?1', '?2')} AS si`)
    .bind(zonaId, usuarioId ?? '')
    .first<{ si: number }>();
  return f?.si === 1;
}

/** `abiertoEn`, y si no lo está responde con su mensaje. */
export async function exigirAbierto(db: D1Database, zonaId: string, usuarioId: string | null) {
  if (!(await abiertoEn(db, zonaId, usuarioId)))
    throw new ErrorDatos('Camiones no está disponible en esa ciudad.', undefined, 409);
}

/** Milisegundos de una fecha de la base («AAAA-MM-DD HH:MM:SS», UTC). */
export const aMs = (sql: string) => Date.parse(`${sql.replace(' ', 'T')}Z`);

/** El instante (ms) en que termina ese día en la ciudad. */
export function finDelDia(dia: string, zonaHoraria: string): number {
  const utc = Date.parse(`${dia}T24:00:00Z`);
  const l = relojDe(zonaHoraria, new Date(utc));
  // Lo que marca el reloj de la ciudad en ese instante dice cuánto se le resta o se le suma.
  return utc - (Date.parse(`${l.hoy}T${String(l.hora).padStart(2, '0')}:00:00Z`) - utc);
}

/** Cuándo vence una carga, y con ella los precios que le contestaron: al pasar su día o a los siete días. */
export const venceCarga = (
  g: { dia: string; creado_en: string },
  zonaHoraria: string,
  cfg: Pick<ConfigCamiones, 'diasAbierta'>,
): number =>
  Math.min(finDelDia(g.dia, zonaHoraria), aMs(g.creado_en) + cfg.diasAbierta * 86_400_000);

/** El día de un flete: de hoy a tres meses. Vale al publicar, al republicar, en el acuerdo y al moverlo. */
export function exigirDiaDeFlete(dia: string, hoy: string): void {
  if (!esDia(dia) || dia < hoy)
    throw new ErrorDatos('Elige el día del viaje: hoy o más adelante.', 'dia', 422);
  if (Date.parse(`${dia}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`) > DIAS_MAX_FLETE * 86_400_000)
    throw new ErrorDatos('Elige un día de los próximos tres meses.', 'dia', 422);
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
const SQL_ESTRELLAS = (
  dias: string,
  cuenta: 'AVG(q.estrellas)' | 'COUNT(*)',
) => `(SELECT ${cuenta} FROM camiones_calificaciones q
   WHERE q.para_id = u.id AND q.de = 'cliente'
     AND (q.creado_en < datetime('now', ${dias})
       OR EXISTS (SELECT 1 FROM camiones_calificaciones o WHERE o.acuerdo_id = q.acuerdo_id AND o.de = 'conductor')))`;

/** Vigente hoy: el día cuenta hasta que termina en Venezuela. */
export const SQL_ROTC_VIGENTE = (vehiculo: string) =>
  `EXISTS (SELECT 1 FROM camiones_permisos pr WHERE pr.vehiculo_id = ${vehiculo} AND pr.tipo = 'rotc'
     AND pr.estado = 'aprobado' AND pr.vence_en >= date('now', '-4 hours'))`;

type FilaCamion = {
  id: string;
  conductorId: string;
  carroceria: string;
  marca: string;
  modelo: string;
  nombre: string;
  capacidadKg: number | null;
  volumenM3: number | null;
  fotos: string | null;
  nota: string | null;
  oculta: number;
  rotc: number;
  conectado: number;
  estrellas: number | null;
  calificaciones: number;
  viajes: number;
  ciudad: string;
  zonaId: string;
};

const SQL_CAMION = (
  dias: string,
) => `SELECT v.id, u.id AS conductorId, v.carroceria, v.marca, v.modelo, u.nombre,
        f.capacidad_kg AS capacidadKg, f.volumen_m3 AS volumenM3, ${SQL_FOTOS_PUBLICAS('f')} AS fotos, f.nota,
        EXISTS (SELECT 1 FROM contenido_oculto oc WHERE oc.tipo = 'ficha_camion' AND oc.ref = v.id) AS oculta,
        ${SQL_ROTC_VIGENTE('v.id')} AS rotc,
        CASE WHEN ${SQL_CONECTADO_REAL} THEN 1 ELSE 0 END AS conectado,
        ${SQL_ESTRELLAS(dias, 'AVG(q.estrellas)')} AS estrellas,
        ${SQL_ESTRELLAS(dias, 'COUNT(*)')} AS calificaciones,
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

/** La dirección pública de una foto: su nombre no se repite, así que la caché nunca muestra una vieja. */
const rutaDeFoto = (vehiculoId: string, clave: string) =>
  `/datos/camiones/${vehiculoId}/fotos/${idDeFoto(clave)}`;

function aPublico(r: FilaCamion, idioma: Idioma): CamionPublico {
  // Si el equipo ocultó el aviso (lo reportaron), el camión sigue saliendo, sin su nota ni sus fotos.
  const fotos = r.oculta ? [] : clavesDe(r.fotos).map((k) => rutaDeFoto(r.id, k));
  return {
    id: r.id,
    nombre: nombreDeCamion(r.carroceria, idioma),
    carroceria: r.carroceria,
    capacidad: capacidadDeCamion(r.carroceria, r.capacidadKg, idioma),
    volumen: volumenDeCamion(r.volumenM3, idioma),
    ciudad: r.ciudad,
    zonaId: r.zonaId,
    conectado: r.conectado === 1,
    foto: fotos[0] ?? '',
    fotos,
    conductor: primerNombre(r.nombre),
    nota: r.oculta ? '' : (r.nota ?? ''),
    // Solo entran al directorio los aprobados: conductor (identidad), documentos y vehículo.
    verificado: true,
    rotc: r.rotc === 1,
    estrellas: r.estrellas === null ? null : Math.round(Number(r.estrellas) * 10) / 10,
    calificaciones: Number(r.calificaciones),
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
         AND ${sqlCamionALaVista('d.zona_id', 'u.id', '?2')}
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
    .prepare(
      `${SQL_CAMION(dias(cfg))} AND v.id = ?1 AND ${sqlSinBloqueo('u.id', '?2')}
         AND ${sqlCamionALaVista('d.zona_id', 'u.id', '?2')} LIMIT 1`,
    )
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

/** C-CAMIONES-ASISTENTE: las carrocerías de ese tipo de camión, para `json_each`; `null` = cualquiera. */
export const jsonDeTipo = (tipo: TipoDeCamion | null | undefined) => {
  const son = carroceriasDeTipo(tipo);
  return son && JSON.stringify(son);
};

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
  tipo: TipoDeCamion | null = null,
): Promise<CamionPublico | null> {
  const r = await db
    .prepare(
      `${SQL_CAMION(dias(cfg))} AND u.id = ?1 AND (?2 IS NULL OR v.id = ?2)
          AND (?3 IS NULL OR ${SQL_CAPACIDAD_KG} >= ?3)
          AND (?4 IS NULL OR v.carroceria IN (SELECT value FROM json_each(?4))) ORDER BY v.creado_en LIMIT 1`,
    )
    .bind(conductorId, vehiculoId, pesoKg, jsonDeTipo(tipo))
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
  /** Lo que ve el conductor mientras no está aceptado (C-CAMIONES-SOLO-SECTOR). */
  recoger_visto?: string | null;
  entregar_visto?: string | null;
  dia: string;
  precio: number;
  moneda: string;
  pais: string;
  cuando_paga: MomentoPago;
  dia_propuesto: string | null;
  dia_propuesto_por: 'cliente' | 'conductor' | null;
  pago_carga_avisado_en: string | null;
  pago_carga_en: string | null;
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
  /** Lo que hoy tiene apartado en el libro para este flete. */
  comision_apartada: number;
  comision_estado: 'sin_cobro' | 'cobrada';
  /** El equipo resolvió no cobrarla: no se retoma nunca. */
  comision_anulada_en: string | null;
  /** 1 = el cliente aceptó desde fuera del país del flete: su aviso dice que puede pagar un familiar. */
  cliente_fuera: number;
  creado_en: string;
  en_disputa: number;
  cliente?: string;
  conductor?: string;
  peso_kg?: number | null;
  /** Quién carga y en qué pisos, en JSON (C-CAMIONES-MUDANZA). */
  mudanza?: string | null;
  /** Quién recibe al camión en cada punta, en JSON (C-CAMIONES-ENCARGADO). */
  encargados?: string | null;
  /** Los papeles del flete, en JSON. */
  documentos?: string | null;
  zona_horaria?: string;
  /** La clave de la portada del camión, si tiene una foto que se puede mostrar. */
  foto_camion?: string | null;
  /** El problema abierto más reciente, en JSON. */
  problema?: string | null;
  estrellas_cliente?: number | null;
  estrellas_cliente_en?: string | null;
  estrellas_conductor?: number | null;
  estrellas_conductor_en?: string | null;
};

const SQL_CALIFICACION = (de: 'cliente' | 'conductor', columna: 'estrellas' | 'creado_en') =>
  `(SELECT q.${columna} FROM camiones_calificaciones q WHERE q.acuerdo_id = a.id AND q.de = '${de}')`;

/** Condición SQL sobre `a`: alguien contó un problema de ese flete y el equipo no lo ha resuelto. */
const SQL_PROBLEMA_ABIERTO =
  'EXISTS (SELECT 1 FROM camiones_problemas p WHERE p.acuerdo_id = a.id AND p.resuelto_en IS NULL)';

/**
 * Condición SQL sobre `a`: el flete sigue vivo. Pagado, se da por cerrado solo si no quedó un problema
 * abierto ni una disputa: mientras el equipo lo revisa, los dos lo siguen viendo.
 */
export const SQL_FLETE_VIVO = `(a.estado = 'aceptado' AND (a.paso != 'pagado' OR a.en_disputa = 1 OR ${SQL_PROBLEMA_ABIERTO}))`;

/** Condición SQL sobre `a`: nada automático lo toca (ni avisos de atraso, ni cierres). */
export const SQL_FLETE_EN_REVISION = `(a.en_disputa = 1 OR ${SQL_PROBLEMA_ABIERTO})`;

/** Lo que queda escrito en un flete que se cerró solo (nadie marcó la recogida): así lo reconoce el equipo. */
export const MOTIVO_CIERRE_SOLO = 'Pasaron siete días del día acordado y nadie marcó la recogida.';

/** Lo apartado de un flete (`a`) según el libro, por el índice de la referencia. */
export const SQL_APARTADA = `(SELECT COALESCE(SUM(l.monto), 0) FROM libro l
          WHERE l.referencia >= 'reserva_camion:' || a.id || ':' AND l.referencia < 'reserva_camion:' || a.id || ';'
            AND l.bolsillo = 'reservado')`;

const sqlSiONo = (x: string) =>
  `json(CASE ${x} WHEN 1 THEN 'true' WHEN 0 THEN 'false' ELSE 'null' END)`;
export const SQL_ACUERDO = `SELECT a.*, ${SQL_APARTADA} AS comision_apartada, cl.nombre AS cliente, co.nombre AS conductor,
        (SELECT g.peso_kg FROM camiones_cargas g WHERE g.id = a.carga_id) AS peso_kg,
        (SELECT json_object('quienCarga', g.quien_carga, 'pisoRecoger', g.piso_recoger, 'pisoEntregar', g.piso_entregar,
                            'tipoCarga', g.tipo_carga, 'guia', g.guia, 'hora', g.hora, 'ayudantes', g.ayudantes,
                            'ascensorRecoger', ${sqlSiONo('g.ascensor_recoger')},
                            'ascensorEntregar', ${sqlSiONo('g.ascensor_entregar')}, 'tipoCamion', g.tipo_camion,
                            'fotos', json((SELECT json_group_array(id) FROM (SELECT fc.id FROM camiones_fotos_carga fc
                                             WHERE fc.carga_id = g.id ORDER BY fc.creado_en, fc.rowid))))
           FROM camiones_cargas g WHERE g.id = a.carga_id) AS mudanza,
        (SELECT json_object(
                  'recoger', CASE WHEN COALESCE(g.recibe_recoger_nombre, g.recibe_recoger_tel) IS NOT NULL THEN
                    json_object('nombre', COALESCE(g.recibe_recoger_nombre, ''), 'telefono', COALESCE(g.recibe_recoger_tel, '')) END,
                  'entregar', CASE WHEN COALESCE(g.recibe_entregar_nombre, g.recibe_entregar_tel) IS NOT NULL THEN
                    json_object('nombre', COALESCE(g.recibe_entregar_nombre, ''), 'telefono', COALESCE(g.recibe_entregar_tel, '')) END)
           FROM camiones_cargas g WHERE g.id = a.carga_id) AS encargados,
        (SELECT json_group_array(json_object('id', d.id, 'nombre', d.nombre, 'tipo', d.tipo)) FROM
          (SELECT * FROM camiones_documentos WHERE acuerdo_id = a.id ORDER BY creado_en, rowid) d) AS documentos,
        -- C-CAMIONES-SOLO-SECTOR: el sector de la carga; en las de antes, la ciudad.
        COALESCE((SELECT NULLIF(g.recoger_sector, '') FROM camiones_cargas g WHERE g.id = a.carga_id),
          (SELECT z.nombre FROM zonas z WHERE z.id = a.zona_id)) AS recoger_visto,
        COALESCE((SELECT NULLIF(g.entregar_sector, '') FROM camiones_cargas g WHERE g.id = a.carga_id),
          (SELECT z.nombre FROM zonas z WHERE z.id = a.zona_entrega_id)) AS entregar_visto,
        (SELECT z.zona_horaria FROM zonas z WHERE z.id = a.zona_id) AS zona_horaria,
        (SELECT json_extract(${SQL_FOTOS_PUBLICAS('f')}, '$[0]') FROM camiones_fichas f WHERE f.vehiculo_id = a.vehiculo_id AND f.visible = 1
            AND NOT EXISTS (SELECT 1 FROM contenido_oculto oc WHERE oc.tipo = 'ficha_camion' AND oc.ref = f.vehiculo_id)) AS foto_camion,
        (SELECT json_object('texto', p.texto, 'de', p.de, 'creadoEn', p.creado_en) FROM camiones_problemas p
          WHERE p.acuerdo_id = a.id AND p.resuelto_en IS NULL ORDER BY p.creado_en DESC, p.rowid DESC LIMIT 1) AS problema,
        ${SQL_CALIFICACION('cliente', 'estrellas')} AS estrellas_cliente,
        ${SQL_CALIFICACION('cliente', 'creado_en')} AS estrellas_cliente_en,
        ${SQL_CALIFICACION('conductor', 'estrellas')} AS estrellas_conductor,
        ${SQL_CALIFICACION('conductor', 'creado_en')} AS estrellas_conductor_en
   FROM camiones_acuerdos a
   JOIN usuarios cl ON cl.id = a.cliente_id
   JOIN usuarios co ON co.id = a.conductor_id`;

/** Condición SQL sobre `a`: una propuesta entre dos con un bloqueo no se ve; un flete contratado, sí. */
export const SQL_ACUERDO_A_LA_VISTA = `(a.paso IS NOT NULL OR ${sqlSinBloqueo('a.cliente_id', 'a.conductor_id')})`;

/**
 * El acuerdo como lo ve uno de los dos: nombres de pila, nunca un celular ni un apellido. La
 * calificación que le pusieron a `quien` solo va cuando ya es pública (a ciegas).
 */
export function acuerdoPublico(
  a: FilaAcuerdo,
  idioma: Idioma,
  quien: 'cliente' | 'conductor',
  cfg: ConfigCamiones,
): AcuerdoDeCamion {
  const [mia, recibida, recibidaEn] =
    quien === 'cliente'
      ? [a.estrellas_cliente, a.estrellas_conductor, a.estrellas_conductor_en]
      : [a.estrellas_conductor, a.estrellas_cliente, a.estrellas_cliente_en];
  const seVe =
    recibida != null &&
    calificacionPublicada(
      { calificaronLosDos: mia != null, creadaMs: aMs(recibidaEn ?? '') },
      Date.now(),
      cfg,
    );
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
    // C-CAMIONES-SOLO-SECTOR: al conductor, la dirección solo con el flete contratado.
    ...(quien === 'conductor' && a.estado !== 'aceptado'
      ? acuerdoALaVista(a, idioma)
      : { recoger: a.recoger, entregar: a.entregar }),
    dia: a.dia,
    zonaHoraria: a.zona_horaria ?? 'UTC',
    diaPropuesto:
      a.paso === 'contratado' && a.dia_propuesto && a.dia_propuesto_por
        ? { dia: a.dia_propuesto, por: a.dia_propuesto_por }
        : null,
    precio: a.precio,
    moneda: a.moneda,
    cuandoPaga: a.cuando_paga,
    pagoCarga: {
      avisado: Boolean(a.pago_carga_avisado_en) && !a.pago_carga_en,
      confirmado: Boolean(a.pago_carga_en),
    },
    paso: a.paso,
    pasos,
    pagoAvisado: Boolean(a.pago_avisado_en) && !a.pagado_en,
    clienteDicePagado: Boolean(a.pago_avisado_en),
    fotoRecogida: a.foto_recogida ? `/datos/camiones/acuerdos/${a.id}/foto-recogida` : '',
    conductor: primerNombre(a.conductor),
    cliente: primerNombre(a.cliente),
    camion: nombreDeCamion(a.carroceria, idioma),
    fotoCamion: a.foto_camion ? rutaDeFoto(a.vehiculo_id, a.foto_camion) : '',
    pesoKg: a.peso_kg ?? null,
    ...(a.mudanza ? (JSON.parse(a.mudanza) as Mudanza) : {}),
    documentos:
      a.estado === 'aceptado' && a.documentos
        ? (JSON.parse(a.documentos) as DocumentoDeFlete[])
        : [],
    // C-CAMIONES-ENCARGADO: al conductor, solo con el flete contratado y sin terminar.
    encargados:
      a.encargados &&
      a.estado === 'aceptado' &&
      (quien === 'cliente' || (a.paso !== null && a.paso !== 'pagado'))
        ? (JSON.parse(a.encargados) as Encargados)
        : null,
    miCalificacion: mia ?? null,
    calificacionRecibida: seVe ? recibida : null,
    problema: a.problema ? (JSON.parse(a.problema) as ProblemaDeFlete) : null,
    enDisputa: a.en_disputa === 1,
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

export { desdeFuera } from './desdeFuera';

/** El idioma en que pidió la app: el mismo criterio de todo el servidor (inglés si no dice español). */
export const idiomaDe = (c: { req: { header: (n: string) => string | undefined } }): Idioma =>
  idiomaDeLaPeticion((n) => c.req.header(n));

/** El camión, si es de ese conductor y sale en Camiones. */
export async function camionPropio(db: D1Database, vehiculoId: string, conductorId: string) {
  const v = await db
    .prepare(
      `SELECT id FROM vehiculos WHERE id = ? AND conductor_id = ? AND tipo = 'carro'
          AND estado != 'retirado' AND carroceria IN (${LISTA_CARROCERIAS})`,
    )
    .bind(vehiculoId, conductorId)
    .first<{ id: string }>();
  if (!v) throw new ErrorDatos('No encontramos ese camión entre tus vehículos.', undefined, 404);
  return v.id;
}
