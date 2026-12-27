import { correoNoDePruebaSql } from './correosDePrueba';
import { ESQUEMA_FASE3 } from './esquemaFase3';

/**
 * C-APROBADOS-NO-ELEGIBLES (23 nov 2026, Richard: «dos conductores reales registrados y ninguno ha
 * recibido una carrera»). Canario: conductores con un vehículo APROBADO por el equipo que el reparto
 * NO tomaría aunque abrieran Driver ahora mismo, con el motivo de cada uno. Todos los países.
 *
 * No es una regla aparte que pueda mentir: la lista de «aptos» sale del MISMO texto de la vista
 * `conductores_elegibles` que usa el reparto, solo sin la condición de estar conectado (estar
 * conectado y con ubicación fresca depende de que el conductor abra la app, no del equipo).
 * Solo lee: una consulta por llamada, sin escribir nada (regla de la nube).
 */

const VISTA = ESQUEMA_FASE3.find((s) => s.includes('VIEW IF NOT EXISTS conductores_elegibles'));
const CABEZA = 'CREATE VIEW IF NOT EXISTS conductores_elegibles AS';
const CONECTADO = 'WHERE d.conectado = 1\n   AND ';
const DESDE = '  FROM repartidores d\n';
/**
 * C-APTO-SIN-CONECTAR (1 dic 2026, Richard: un conductor real de Guayana salía «Todavía no puede
 * trabajar: le falta aprobar un requisito de su servicio (el equipo)» con todo aprobado). Desde los
 * servicios «al momento» (16 nov 2026), la preferencia de un servicio ES estar conectado a él:
 * desconectarse la pone en 0 y conectarse la vuelve a 1. «Apto» pregunta qué le daría el reparto con
 * solo conectarse, así que tampoco mira esta preferencia (igual que no mira `conectado`).
 */
const PREFERENCIA =
  '  JOIN preferencias_servicio p ON p.conductor_id = d.usuario_id AND p.servicio_id = s.id AND p.activa = 1\n';

/**
 * La vista del reparto sin «conectado»: quien recibiría viajes con solo abrir Driver. Con `desde` (una
 * tabla o CTE con columna `id`), solo esos conductores, para no recorrer a todos.
 */
export function sqlAptos(vista: string | undefined = VISTA, desde?: string): string {
  // Si alguien cambia la vista y esto deja de encajar, se rompe aquí (y su prueba), nunca en silencio.
  if (
    !vista ||
    !vista.includes(CABEZA) ||
    !vista.includes(CONECTADO) ||
    !vista.includes(DESDE) ||
    !vista.includes(PREFERENCIA)
  )
    throw new Error('aprobadosNoElegibles: la vista conductores_elegibles cambió de forma');
  const sql = vista.replace(CABEZA, '').replace(CONECTADO, 'WHERE ').replace(PREFERENCIA, '');
  // CROSS JOIN fija el orden en SQLite: primero la lista corta, después cada conductor por su clave.
  return desde
    ? sql.replace(
        DESDE,
        `  FROM ${desde} CROSS JOIN repartidores d ON d.usuario_id = ${desde}.id\n`,
      )
    : sql;
}

/**
 * C-PENDIENTES-SOLO-NUEVOS (2 dic 2026, Richard: «cuando le salga el "puede trabajar", ya no pueden estar
 * allí… eso estorba con los demás que vengan»). Condición SQL: el conductor `col` ya puede trabajar
 * (la MISMA vista del reparto, sin «conectado»; es la luz verde del panel).
 */
export const puedeTrabajarSql = (col: string) => `${col} IN (SELECT value FROM json_each(?))`;

export type MotivoNoElegible =
  | 'sin_vehiculo_activo'
  | 'vehiculo_activo_sin_aprobar'
  | 'servicio_cerrado_en_zona'
  /** Ya no sale (C-APTO-SIN-CONECTAR): un servicio apagado es estar desconectado de él. */
  | 'servicio_apagado'
  | 'bloqueado'
  /** C-CANARIO-SOLO-LO-DEL-EQUIPO: subió un papel y espera la revisión del equipo (es nuestro). */
  | 'documento_pendiente_del_equipo'
  /** C-CANARIO-SOLO-LO-DEL-EQUIPO: con su plazo vencido, nunca subió el registro o el seguro (es suyo). */
  | 'falta_papel_del_conductor'
  | 'papeles_o_habilitacion';

/** Quién puede resolverlo: el equipo (rojo) o el conductor / la apertura de su zona (solo un número). */
export type EsperaA = 'equipo' | 'conductor';

/** Los motivos que no resuelve el equipo: no ponen la salud en rojo (C-CANARIO-SOLO-LO-DEL-EQUIPO). */
const MOTIVOS_DEL_CONDUCTOR: ReadonlySet<MotivoNoElegible> = new Set([
  'falta_papel_del_conductor',
  'servicio_cerrado_en_zona',
]);

export type AprobadoNoElegible = {
  conductorId: string;
  codigo: string | null;
  zonaId: string | null;
  esPrueba: boolean;
  /** Cuenta de revisión de las tiendas: se lista, pero no pone el canario en rojo. */
  esRevisor: boolean;
  /** C-SALUD-SIN-CUENTAS-DE-EJEMPLO: correo de ejemplo o de guion; se lista, pero no pone el canario en rojo. */
  deEjemplo: boolean;
  motivo: MotivoNoElegible;
  /** Quién puede resolverlo. Solo `equipo` pone el canario en rojo. */
  espera: EsperaA;
};

/** Servicio abierto en su zona (o solo de pruebas, para una cuenta de prueba) para ese vehículo. */
const SERVICIO_ABIERTO = (v: string) => `EXISTS (
  SELECT 1 FROM servicio_vehiculos sv JOIN servicios s ON s.id = sv.servicio_id AND s.estado = 'disponible'
    JOIN servicios_implementados si ON si.servicio_id = s.id
   WHERE sv.vehiculo_tipo = ${v}.tipo AND (
         EXISTS (SELECT 1 FROM servicios_zona sz WHERE sz.zona_id = d.zona_id AND sz.servicio_id = s.id
                  AND sz.estado = 'disponible'
                  AND (sz.activo_desde IS NULL OR sz.activo_desde <= datetime('now'))
                  AND (sz.activo_hasta IS NULL OR sz.activo_hasta > datetime('now')))
      OR (u.es_prueba = 1 AND EXISTS (SELECT 1 FROM servicios_prueba sp
                                       WHERE sp.servicio_id = s.id AND sp.zona_id = d.zona_id)))
     %PREF%)`;

/**
 * C-CARA-PARA-TRABAJAR / C-CEDULA-PARA-EMPEZAR: dentro del plazo, a quien le falta lo que su país pide
 * «para empezar» (la foto de la cara, el documento subido, la identidad aprobada) le toca a ÉL, no al
 * equipo: no es un aprobado que el reparto ignore y no pone el canario en rojo.
 */
const LE_TOCA_AL_CONDUCTOR = `EXISTS (
  SELECT 1 FROM plazo_papeles pp JOIN zonas z ON z.id = d.zona_id
   WHERE pp.conductor_id = d.usuario_id AND pp.estado = 'en_plazo' AND pp.vence_en > datetime('now')
     AND EXISTS (SELECT 1 FROM politica_requisitos x
                  WHERE x.pais = z.pais AND x.regla = 'para_empezar' AND (
                        (x.requisito = 'cara' AND NOT EXISTS (
                           SELECT 1 FROM kyc k WHERE k.usuario_id = d.usuario_id AND k.selfie IS NOT NULL))
                     OR (x.requisito = 'identidad' AND NOT EXISTS (
                           SELECT 1 FROM kyc k WHERE k.usuario_id = d.usuario_id AND k.estado = 'aprobado'))
                     OR (x.requisito LIKE 'documento@%' AND pp.empieza_en >= substr(x.requisito, 11)
                         AND NOT EXISTS (
                           SELECT 1 FROM kyc k WHERE k.usuario_id = d.usuario_id AND k.doc_frente IS NOT NULL))
                     -- C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente de su vehículo también es suya.
                     OR (x.requisito LIKE 'foto_vehiculo@%' AND NOT EXISTS (
                           SELECT 1 FROM vehiculo_documentos vd
                            WHERE vd.vehiculo_id = d.vehiculo_activo_id AND vd.tipo = 'foto_frente'
                              AND vd.estado IN ('pendiente', 'aprobado'))))))`;

/**
 * C-CANARIO-PEDIDO-AL-CONDUCTOR (15 dic 2026): un conductor con un pedido de reemplazo vigente (el equipo
 * le pidió de nuevo una foto o documento y lo bloqueó hasta que lo mande) espera por ÉL, no por el
 * equipo: es un bloqueo a propósito, no un aprobado que el reparto ignore por error. No pone el canario en
 * rojo mientras el pedido sea reciente; si pasan más de `DIAS_PEDIDO_AL_CONDUCTOR` días sin que lo mande,
 * es un caso que nadie atendió y vuelve a salir. Cualquier otro bloqueo sigue saliendo.
 */
export const DIAS_PEDIDO_AL_CONDUCTOR = 14;
const PEDIDO_AL_CONDUCTOR = `EXISTS (
  SELECT 1 FROM conductor_bloqueos b WHERE b.conductor_id = d.usuario_id
     AND b.levantado_en IS NULL AND (b.hasta IS NULL OR b.hasta > datetime('now'))
     AND b.motivo LIKE 'pedido_reemplazo:%'
     AND b.desde > datetime('now', '-${DIAS_PEDIDO_AL_CONDUCTOR} days'))`;

/**
 * C-CANARIO-SOLO-LO-DEL-EQUIPO (22 dic 2026): lo que exige el reparto del vehículo con motor fuera de su
 * plazo (el registro y el seguro aprobados, como la vista `conductores_elegibles`). `va` es su vehículo activo.
 * Subido y sin revisar = del equipo; sin subir (o el seguro vencido sin renovar) = del conductor.
 */
const CON_MOTOR_SIN_PLAZO = `va.tipo IN ('carro', 'moto', 'scooter') AND NOT EXISTS (
  SELECT 1 FROM plazo_papeles pp WHERE pp.conductor_id = d.usuario_id
     AND pp.estado = 'en_plazo' AND pp.vence_en > datetime('now'))`;
const DOC_PENDIENTE_DEL_EQUIPO = `(${CON_MOTOR_SIN_PLAZO} AND EXISTS (
  SELECT 1 FROM vehiculo_documentos vd WHERE vd.vehiculo_id = va.id
     AND vd.tipo IN ('registro', 'seguro') AND vd.estado = 'pendiente'))`;
const SIN_SUBIR_REGISTRO_O_SEGURO = `(
  NOT EXISTS (SELECT 1 FROM vehiculo_documentos vd WHERE vd.vehiculo_id = va.id
                 AND vd.tipo = 'registro' AND vd.estado IN ('pendiente', 'aprobado'))
  OR NOT EXISTS (SELECT 1 FROM vehiculo_documentos vd WHERE vd.vehiculo_id = va.id AND vd.tipo = 'seguro'
                 AND (vd.estado = 'pendiente'
                      OR (vd.estado = 'aprobado' AND (vd.vence_en IS NULL OR vd.vence_en > datetime('now'))))))`;
const FALTA_PAPEL_DEL_CONDUCTOR = `(${CON_MOTOR_SIN_PLAZO} AND ${SIN_SUBIR_REGISTRO_O_SEGURO})`;

/**
 * C-PLAZO-AVISA-LO-QUE-FALTA (22 dic 2026): ¿a este conductor le falta SUBIR el registro o el seguro del
 * vehículo que exige el reparto cuando termine su plazo? (Un papel subido y sin revisar no cuenta: ese es del
 * equipo.) Así el plazo le avisa y no le da más días «por una demora nuestra» que no existe.
 */
export async function faltaSubirPapelDelReparto(db: D1Database, id: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM repartidores d
         JOIN vehiculos va ON va.id = d.vehiculo_activo_id AND va.conductor_id = d.usuario_id
          AND va.tipo IN ('carro', 'moto', 'scooter') AND va.estado NOT IN ('rechazado', 'suspendido', 'retirado')
        WHERE d.usuario_id = ? AND ${SIN_SUBIR_REGISTRO_O_SEGURO}`,
    )
    .bind(id)
    .first();
  return Boolean(f);
}

export async function aprobadosNoElegibles(
  db: D1Database,
  limite = 50,
  /** El alcance de quien mira (un encargado de zona ve solo los suyos): `' AND …'` sobre `d.usuario_id`. */
  alcance: { sql: string; valores: unknown[] } = { sql: '', valores: [] },
): Promise<AprobadoNoElegible[]> {
  const { results } = await db
    .prepare(
      `WITH ap AS MATERIALIZED (
         SELECT v.conductor_id AS id FROM vehiculos v WHERE v.estado = 'aprobado' GROUP BY v.conductor_id
       ),
       aptos AS MATERIALIZED (${sqlAptos(VISTA, 'ap')})
       SELECT d.usuario_id AS conductor_id, d.codigo, d.zona_id, COALESCE(u.es_prueba, 0) AS es_prueba,
              EXISTS (SELECT 1 FROM revisores rv WHERE rv.correo = u.correo) AS es_revisor,
              CASE WHEN ${correoNoDePruebaSql('u.correo')} THEN 0 ELSE 1 END AS de_ejemplo,
              CASE
                WHEN va.id IS NULL THEN 'sin_vehiculo_activo'
                WHEN va.estado <> 'aprobado' AND NOT EXISTS (
                       SELECT 1 FROM plazo_papeles pp WHERE pp.conductor_id = d.usuario_id
                          AND pp.estado = 'en_plazo' AND pp.vence_en > datetime('now'))
                  THEN 'vehiculo_activo_sin_aprobar'
                -- C-CANARIO-SOLO-LO-DEL-EQUIPO: «cerrado» es que ningún servicio abierto en su zona sirve a su
                -- vehículo, o que los servicios que SÍ tiene (aprobados o por aprobar) están todos cerrados ahí;
                -- un servicio abierto que nunca pidió no cuenta.
                WHEN NOT ${SERVICIO_ABIERTO('va').replace('%PREF%', '')}
                  OR (EXISTS (SELECT 1 FROM habilitaciones hy WHERE hy.conductor_id = d.usuario_id
                                 AND hy.estado IN ('aprobada', 'pendiente'))
                      AND NOT ${SERVICIO_ABIERTO('va').replace(
                        '%PREF%',
                        `AND EXISTS (SELECT 1 FROM habilitaciones hz WHERE hz.conductor_id = d.usuario_id
                                  AND hz.servicio_id = s.id AND hz.estado IN ('aprobada', 'pendiente'))`,
                      )}) THEN 'servicio_cerrado_en_zona'
                WHEN ${DOC_PENDIENTE_DEL_EQUIPO} THEN 'documento_pendiente_del_equipo'
                WHEN ${FALTA_PAPEL_DEL_CONDUCTOR} THEN 'falta_papel_del_conductor'
                WHEN EXISTS (SELECT 1 FROM conductor_bloqueos b WHERE b.conductor_id = d.usuario_id
                               AND b.levantado_en IS NULL AND (b.hasta IS NULL OR b.hasta > datetime('now')))
                  THEN 'bloqueado'
                ELSE 'papeles_o_habilitacion'
              END AS motivo
         FROM ap CROSS JOIN repartidores d ON d.usuario_id = ap.id
         JOIN usuarios u ON u.id = d.usuario_id AND u.activo = 1 AND u.rol = 'repartidor'
         LEFT JOIN vehiculos va ON va.id = d.vehiculo_activo_id AND va.conductor_id = d.usuario_id
        WHERE d.usuario_id NOT IN (SELECT conductor_id FROM aptos)
          AND NOT ${LE_TOCA_AL_CONDUCTOR}
          AND NOT ${PEDIDO_AL_CONDUCTOR}${alcance.sql}
        ORDER BY d.codigo
        LIMIT ?`,
    )
    .bind(...alcance.valores, limite)
    .all<{
      conductor_id: string;
      codigo: string | null;
      zona_id: string | null;
      es_prueba: number;
      es_revisor: number;
      de_ejemplo: number;
      motivo: MotivoNoElegible;
    }>();
  return results.map((r) => ({
    conductorId: r.conductor_id,
    codigo: r.codigo,
    zonaId: r.zona_id,
    esPrueba: r.es_prueba === 1,
    esRevisor: r.es_revisor === 1,
    deEjemplo: r.de_ejemplo === 1,
    motivo: r.motivo,
    espera: MOTIVOS_DEL_CONDUCTOR.has(r.motivo) ? 'conductor' : 'equipo',
  }));
}

/** Piezas de la salud que se ven en rojo y avisan, pero no ponen el sitio en 503. */
export const PIEZAS_DE_OPERACION: ReadonlySet<string> = new Set([
  'aprobadosNoElegibles',
  // C-REGISTRO-TODO-EL-PAIS: un paso fallido de los que esperan su ciudad no es una caída del sitio.
  'esperaCiudades',
  // C-COMISION-VE-POR-DEFECTO: una ciudad con comercios sin comisión es un aviso de negocio, no una
  // caída. Un 0 % puesto a propósito (la palanca de Comida, los guiones de pruebas) dejaba la salud en
  // 503 y frenaba la vista previa y la publicación (12 dic 2026).
  'comisionComercios',
  // C-RESERVA-SIN-VENTANA: una comisión que la reparación del reloj no arregló en una hora es un aviso
  // de dinero para el equipo, no una caída: no frena la publicación ni la vista previa. Va junto a la
  // otra pieza de dinero, y no al final, para que la rama se una sola con las que suman piezas al final.
  'reservasColgadas',
  // C-AVISOS-GENERALES: un aviso a conductores atrasado o trabado se ve en rojo y avisa, sin tumbar el sitio.
  'avisosGenerales',
  // C-PANICO-SIEMPRE-CON-DESTINO: sin nadie del equipo que reciba un pánico, rojo y aviso; el sitio sigue.
  'panicoDestino',
  // C-BUSCADOR-CUOTA: el buscador de direcciones rechazado avisa al equipo; queda marcar el punto en el
  // mapa, y un 503 frenaría justo la publicación que lo arregle.
  'buscadorDirecciones',
  // C-MEDIDOR-BASES: una base al 70 % de un tope avisa al equipo; no es una caída del sitio. Va antes
  // de la otra pieza de la base, y no al final, para que la rama se una sola con las que suman al final.
  'capacidad',
  // C-BASE-POR-PAIS (V4, aislamiento): una base de estado que no responde se ve en rojo y avisa, pero
  // los demás estados siguen: no es una caída del sitio entero (página 6 del plan V4).
  'celdas',
  // C-COPIA-A-SU-HORA: una copia de la base de más de 25 horas es rojo y avisa, pero el sitio funciona.
  'respaldo',
  // C-TRAZO-AVISA: el mapa del conductor sin la línea por las calles avisa al equipo; el sitio sigue.
  'trazo',
]);

/** El canario se llama a menudo: el resultado se guarda en memoria unos minutos (sin escribir nada). */
const MS_MEMORIA = 5 * 60_000;
let memoria: { db: D1Database; en: number; lista: AprobadoNoElegible[] } | null = null;

/** La lista del canario, con su memoria de unos minutos (la misma para la salud y para el número informativo). */
async function listaConMemoria(db: D1Database, ahora: number): Promise<AprobadoNoElegible[]> {
  const lista =
    memoria && memoria.db === db && ahora - memoria.en < MS_MEMORIA
      ? memoria.lista
      : await aprobadosNoElegibles(db);
  if (!memoria || memoria.lista !== lista) memoria = { db, en: ahora, lista };
  return lista;
}

const esReal = (x: AprobadoNoElegible) => !x.esPrueba && !x.esRevisor && !x.deEjemplo;

/**
 * Pieza del canario: «error» si un conductor real aprobado no podría recibir viajes y lo puede resolver el
 * EQUIPO (un documento esperando revisión, un plazo cerrado por error…). C-CANARIO-SOLO-LO-DEL-EQUIPO: lo que
 * espera al conductor (no subió el papel) o a la apertura de su zona no degrada el estado; se cuenta aparte.
 */
export async function saludAprobadosNoElegibles(
  db: D1Database,
  ahora = Date.now(),
): Promise<'ok' | 'error'> {
  const reales = (await listaConMemoria(db, ahora)).filter(esReal);
  const delEquipo = reales.filter((x) => x.espera === 'equipo');
  if (reales.length)
    console.error(
      'salud: aprobados que el reparto no toma',
      `equipo=${delEquipo.length} conductor=${reales.length - delEquipo.length}`,
      reales.map((x) => `${x.codigo ?? x.conductorId}:${x.motivo}`).join(' · '),
    );
  return delEquipo.length ? 'error' : 'ok';
}

/** El número informativo: conductores reales aprobados que esperan al conductor (o a su zona), no al equipo. */
export async function esperanAlConductor(db: D1Database, ahora = Date.now()): Promise<number> {
  return (await listaConMemoria(db, ahora)).filter((x) => esReal(x) && x.espera === 'conductor')
    .length;
}
