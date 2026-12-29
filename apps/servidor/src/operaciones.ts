import { baseReal } from './agrupador';
import { sqlPruebaSinRealesDeCliente } from './pruebaSinReales';
import {
  SEGUNDOS_OFERTA_OPERACION,
  leerSegundosOferta,
  segundosOfertaOperacion,
} from './tiempoOferta';
import { leerRadioOferta } from './radioOferta';
import { guardarTickets } from './recibosAvisos';
import { conductoresConAppVieja } from './appVieja';
import { poderParaComision } from './creditoConductor';
import { cuantosHay } from './canarioLecturas';
import { avisarPasoViaje } from './avisosViaje';
import { avisarSiguesEnCamino, viajesPorAvisarSiguesEnCamino } from './unViajeUnConductor';
import { liberarRegalo } from './regalosDivoox';
import { conductoresParaInvitada } from './fundador';
import { comisionFlota, conComisionFlota } from './flotaComision';
import { liberarSaldoViaje } from './saldoCliente';
import type { Env } from './env';
import { candidatosCercanos, avisarTiempoReal } from './rutas/interno';
import {
  CONFIANZA,
  PLAZAS_XL,
  CARROCERIAS,
  CARROCERIAS_PASAJEROS,
  VEHICULOS_CARGA,
  rangoCargaDeCarroceria,
  type TamanoPaquete,
  acercaAlDestino,
  elegirConRegreso,
  rumboHaciaCasa,
  distanciaKm,
  cuentasQueReciben,
  esPagoACelular,
  formatearMonto,
  vehiculoLlevaPaquete,
  MOTOCARGA,
  SERVICIO_MOTOCARGA,
  SERVICIO_MOTOCARRO,
  MOTOCARRO,
  esServicioDeEnvio,
  RADIO_OFERTA_FABRICA,
  radioDeLaOferta,
} from '@tumbite/compartido';
import { type DestinoActivo, destinosActivos } from './modoDestino';
import type { Celda } from './celdas';
import { reflejarConductor, visitantesDeLaZona } from './visitasConductor';
import { comisionConductor } from './finanzas/conductor';
import { SQL_TARIFA_SERVICIO } from './finanzas/quienPaga';
import { SQL_PUNTOS_ESPERA_MONTO } from './esperaPuntos';
import { soltarCobroViaje } from './viajesCobro';
import { parejasBloqueadas } from './rutas/moderacion';
import { notificar } from './notificaciones';
import { avisarDirectoNoTomado } from './rutas/viajeDirecto';
import { MINUTOS_CONECTADO_SIN_UBICACION } from './conectadosReales';
import { desconectarSinRespuesta } from './ofertasSinRespuesta';
import { cuentaCobroVigenteSql } from './internacional/cuentasCobro';
import {
  CLAVE_REPARTO_TURNOS,
  type EnEspera,
  type Turno,
  elegirTurno,
  modoDeReparto,
} from './turnoReparto';

/**
 * Fase 3 · Exclusividad y asignación (docs/FASE-3-EXCLUSIVIDAD-ASIGNACION.md; V1.2 §3 y §5).
 *
 * Reglas que cuida la BASE (no este archivo):
 *   - Un conductor ocupa UNA fila en conductor_ocupacion: comida (varios pedidos agrupados) u
 *     operación (una sola). Lo incompatible aborta la sentencia entera.
 *   - Aceptar es UNA sentencia con RETURNING: dos conductores a la vez → uno solo gana.
 *   - Cada cambio de viaje exige una transición permitida para ese actor y una clave NUEVA.
 *
 * Moto y Carro siguen apagados: ninguna ruta pública crea operaciones (solo las pruebas del
 * sitio de pruebas). Comida no usa nada de este archivo.
 */

export type ResultadoAceptar =
  | { resultado: 'tomada' | 'ya_es_tuya'; operacionId: string; version: number }
  | { resultado: 'otro_conductor' | 'no_disponible' | 'ocupado' };

/**
 * Segundos que dura una oferta de operación sin ajuste propio. El tiempo de cada servicio y país sale
 * de tiempoOferta.ts (C-OFERTA-30-SEGUNDOS): Moto y Carro, 15.
 */
export { SEGUNDOS_OFERTA_OPERACION };
/**
 * C-REOFERTA-VENCIDA (18 nov 2026, todos los países): quien dejó VENCER la oferta de un viaje (no la
 * vio: app en segundo plano, sin señal) vuelve a recibirla pasado este respiro, después de los que
 * todavía no la vieron. Quien la RECHAZÓ no la recibe otra vez. Antes, una oferta perdida dejaba al
 * pasajero «buscando» hasta el cierre sin conductor si no había otro conductor en la ciudad.
 */
export const SEGUNDOS_RESPIRO_REOFERTA = 30;
/**
 * C-REOFERTA-TOPE (revisor, 18 nov 2026): como mucho tres ofertas del mismo viaje al mismo
 * conductor (la primera y dos vueltas). Sin tope, un conductor que ignora la oferta la recibía cada
 * minuto durante los 10 minutos de búsqueda, con sonido.
 * C-AVISO-EN-TODAS-LAS-VUELTAS (18 dic 2026): antes el aviso al celular iba solo en las dos primeras;
 * en la tercera vuelta la oferta vencía sin que el conductor con la app en el fondo se enterara (11
 * conductores se desconectaron por tres ofertas vencidas seguidas). Ahora suena en cada una de las tres
 * (el tope de tres ofertas ya evita la insistencia sin fin).
 */
export const OFERTAS_POR_CONDUCTOR = 3;
export const AVISOS_POR_CONDUCTOR = OFERTAS_POR_CONDUCTOR;
/**
 * SQL: «este conductor puede recibir (otra vez) la oferta de esta operación». Una «ofrecida» ya
 * vencida cuenta como vencida: sin reloj, nadie la marcó todavía.
 */
export function puedeRecibirOferta(op: string, conductor: string): string {
  return `NOT EXISTS (SELECT 1 FROM ofertas_operacion v WHERE v.operacion_id = ${op} AND v.conductor_id = ${conductor}
     AND NOT (v.estado IN ('vencida', 'ofrecida') AND v.expira_en <= datetime('now', '-${SEGUNDOS_RESPIRO_REOFERTA} seconds')
              AND v.intentos < ${OFERTAS_POR_CONDUCTOR}))`;
}
/**
 * C-CARGA: el tamaño de carga de una carrocería o de un vehículo de Carga pedido, en SQL (0 = no hace
 * Carga). Sale de RANGO_CARGA y rangoCargaDeCarroceria: una sola fuente.
 */
export function sqlRangoCarga(expr: string): string {
  const casos = [...CARROCERIAS, ...VEHICULOS_CARGA]
    .filter((c, i, a) => a.indexOf(c) === i && rangoCargaDeCarroceria(c) > 0)
    .map((c) => `WHEN '${c}' THEN ${rangoCargaDeCarroceria(c)}`)
    .join(' ');
  return `(CASE ${expr} ${casos} ELSE 0 END)`;
}
/** El servicio del catálogo en la capa financiera (C-FIN-POLITICAS). */
const SERVICIO_FINANCIERO = new Map<string, 'ride' | 'car'>([
  ['moto', 'ride'],
  ['carro', 'car'],
  ['carga', 'car'],
]);
/** Cuánto busca conductor un viaje antes de cerrarse como «sin conductor» (M2). */
export const MINUTOS_SIN_CONDUCTOR = 10;
/**
 * Ubicación más vieja que esto ya no es «fresca» para ofrecer.
 * C-DESPACHO-POR-RONDAS (17 dic 2026): era 2 minutos y el latido de 90 s del conductor libre y quieto
 * (C-LATIDO-LIBRE-90S) dejaba su ubicación guardada con hasta 143 s de edad (medido en El Vigía):
 * se salía de la ventana una vez por vuelta. Ahora son 3 minutos: el latido más el margen de la
 * señal que tarda. Un conductor quieto no cambió de sitio, así que su lugar guardado sigue siendo cierto.
 */
export const MINUTOS_UBICACION_VIGENTE = 3;
/**
 * C-DESPACHO-POR-RONDAS: cuánta edad de ubicación se acepta según cuánto lleva buscando el viaje, como
 * Uber y DiDi: primero los de ubicación fresca; si nadie lo tomó, también los conectados con la app en
 * el fondo (su celular no manda ubicación, pero el aviso de la oferta lo despierta), de más cerca a más
 * lejos y siempre después de los frescos. Más allá de la última ronda es un fantasma (olvidó
 * desconectarse): nunca se le ofrece (C-CONECTADO-REAL).
 */
export const RONDAS_UBICACION: ReadonlyArray<{ desdeMin: number; ubicacionMin: number }> = [
  // C-DESPACHO-DIEZ-MINUTOS (18 dic 2026, lanzamiento de Valencia): el primer intento ya toma a quien
  // mandó su ubicación hace menos de 10 minutos (24 de 50 motos estaban en ese grupo y no recibían
  // nada hasta el minuto 1: el pasajero se iba antes). Los de ubicación fresca (menos de 3 minutos)
  // siguen yendo primero por el orden de la lista.
  { desdeMin: 0, ubicacionMin: 10 },
  { desdeMin: 3, ubicacionMin: 20 },
];
export function minutosUbicacionBuscando(minutosBuscando: number): number {
  const m = Number.isFinite(minutosBuscando) ? Math.max(0, minutosBuscando) : 0;
  let max = MINUTOS_UBICACION_VIGENTE;
  for (const r of RONDAS_UBICACION) if (m >= r.desdeMin) max = r.ubicacionMin;
  return max;
}
/**
 * C-RADIO-OFERTA-PRECIO: el techo absoluto de cualquier oferta (y del «¿hay conductores cerca?» sin
 * viaje). El radio de cada viaje sale de `radioDeLaOferta` (largo del viaje, servicio y país) y nunca
 * pasa de aquí. Antes del 17 dic 2026 este era EL radio, igual para todo: un viaje de Moto de 1,58 en
 * Valencia se ofreció hasta a 13,6 km.
 */
export const KM_MAXIMO_OFERTA = 15;

/** El error de la base que significa «ese conductor ya está ocupado». */
export function esConductorOcupado(e: unknown): boolean {
  const m = String((e as { message?: string })?.message ?? e);
  return (
    m.includes('conductor_ocupado_en_otra_operacion') ||
    m.includes('conductor_ocupacion') ||
    m.includes('operaciones_una_activa') ||
    m.includes('operaciones.conductor_id') ||
    m.includes('no_se_cambia_vehiculo_en_operacion')
  );
}

/**
 * Aceptar una oferta de operación. UNA sentencia: o este conductor se la lleva (con su asignación,
 * su evento, su ocupación y las demás ofertas retiradas) o no pasa nada. La misma solicitud
 * repetida (misma clave) responde igual que la primera vez, sin repetir efectos.
 */
export async function aceptarOperacion(
  db: D1Database,
  a: {
    operacionId: string;
    conductorId: string;
    vehiculoId: string;
    clave: string;
    esperaGps?: string;
  },
): Promise<ResultadoAceptar> {
  let fila: { id: string; version: number } | null;
  try {
    const tomar = db
      .prepare(
        `UPDATE operaciones
            SET conductor_id = ?2, vehiculo_id = ?3, ultima_clave = ?4, actualizado_en = datetime('now')
          WHERE id = ?1 AND estado_general = 'buscando' AND conductor_id IS NULL
            AND EXISTS (SELECT 1 FROM ofertas_operacion o
                         WHERE o.operacion_id = ?1 AND o.conductor_id = ?2 AND o.vehiculo_id = ?3
                           AND o.estado = 'ofrecida' AND o.expira_en > datetime('now'))
            AND EXISTS (SELECT 1 FROM conductores_elegibles e
                         WHERE e.conductor_id = ?2 AND e.vehiculo_id = ?3
                           AND e.servicio_id = operaciones.servicio_id AND e.zona_id = operaciones.zona_id)
         ${a.esperaGps ? '' : 'RETURNING id, version'}`,
      )
      .bind(a.operacionId, a.conductorId, a.vehiculoId, a.clave);
    if (!a.esperaGps) fila = await tomar.first<{ id: string; version: number }>();
    else {
      // C-ESPERA-ACREDITADA: una aceptación nueva y su regla quedan en la misma
      // transacción. Ni la repetición ni un cambio de lista alteran una asignación.
      const fijar = db
        .prepare(
          `INSERT INTO proteccion_llegada(operacion_id,conductor_id,asignado_en,regla)
        SELECT o.id,o.conductor_id,v.asignado_en,?3 FROM operaciones o JOIN viajes v ON v.operacion_id=o.id
        WHERE changes()=1 AND o.id=?1 AND o.conductor_id=?2 AND o.tipo_operacion='viaje_pasajero'
          AND o.servicio_id IN ('carro','moto') AND v.estado='asignado'
        ON CONFLICT(operacion_id) DO UPDATE SET conductor_id=?2,asignado_en=excluded.asignado_en,regla=?3,
          salida=0,ultimo_gps=NULL,desde_gps=NULL`,
        )
        .bind(a.operacionId, a.conductorId, a.esperaGps);
      const leer = db.prepare('SELECT id,version FROM operaciones WHERE id=?').bind(a.operacionId);
      const [resultado, , operacion] = await db.batch<{ id: string; version: number }>([
        tomar,
        fijar,
        leer,
      ]);
      fila = resultado?.meta.changes ? (operacion?.results[0] ?? null) : null;
    }
  } catch (e) {
    if (esConductorOcupado(e)) return { resultado: 'ocupado' };
    throw e;
  }
  if (fila) return { resultado: 'tomada', operacionId: fila.id, version: Number(fila.version) };
  return porQueNoSeTomo(db, a.operacionId, a.conductorId);
}

/**
 * Por qué ese conductor no se queda con el viaje (o si ya es suyo). Solo lee. La usan `aceptarOperacion`
 * después de intentarlo y la ruta de aceptar antes de apartar nada, cuando la oferta ya cerró
 * (C-RESERVA-POR-VUELTA).
 */
export async function porQueNoSeTomo(
  db: D1Database,
  operacionId: string,
  conductorId: string,
): Promise<ResultadoAceptar> {
  const r = await db
    .prepare(
      `SELECT CASE
                WHEN o.conductor_id = ?2 AND o.estado_general IN ('asignada', 'en_curso') THEN 'ya_es_tuya'
                WHEN o.conductor_id IS NOT NULL THEN 'otro_conductor'
                ELSE 'no_disponible' END AS resultado, o.version
         FROM operaciones o WHERE o.id = ?1`,
    )
    .bind(operacionId, conductorId)
    .first<{ resultado: 'ya_es_tuya' | 'otro_conductor' | 'no_disponible'; version: number }>();
  if (!r) return { resultado: 'no_disponible' };
  if (r.resultado === 'ya_es_tuya')
    return { resultado: 'ya_es_tuya', operacionId, version: Number(r.version) };
  // Si no la tomó porque ya está ocupado con otra cosa, se le dice eso (no «otro la tomó»).
  if (r.resultado === 'no_disponible') {
    const ocupado = await db
      .prepare('SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?')
      .bind(conductorId)
      .first();
    if (ocupado) return { resultado: 'ocupado' };
  }
  return { resultado: r.resultado };
}

/** El conductor se baja antes de iniciar: el viaje vuelve a buscar. UNA sentencia. */
export async function liberarViaje(
  db: D1Database,
  a: { operacionId: string; conductorId: string; motivo: string; clave: string },
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE viajes
          SET estado = 'buscando', liberaciones = liberaciones + 1,
              ultimo_actor = 'conductor', ultimo_actor_id = ?2, ultima_clave = ?4, motivo_transicion = ?3
        WHERE operacion_id = ?1 AND estado IN ('asignado', 'conductor_llego')
          AND (SELECT conductor_id FROM operaciones WHERE id = ?1) = ?2`,
    )
    .bind(a.operacionId, a.conductorId, a.motivo.slice(0, 200), a.clave)
    .run();
  return Boolean(r.meta.changes);
}

export type ActorViaje = 'cliente' | 'conductor' | 'soporte' | 'sistema';

/**
 * Cualquier otra transición (llegó, inició, terminó, canceló, no se presentó, sin conductor).
 * La base rechaza lo no permitido y lo hecho sin clave nueva. Devuelve si cambió.
 */
export async function cambiarEstadoViaje(
  db: D1Database,
  a: {
    operacionId: string;
    desde: string;
    hacia: string;
    actor: ActorViaje;
    actorId: string | null;
    clave: string;
    motivo?: string;
    /**
     * C-VIAJE-PARADAS: el cambio no pasa si queda una parada por hacer (o detenido en una). Va en la
     * MISMA sentencia: una parada agregada en ese instante no se queda sin hacer en un viaje terminado.
     */
    sinParadasPendientes?: boolean;
    /** Solo en el inicio de una recogida protegida que llegó con demora breve. */
    topeEsperaProtegidaS?: number;
  },
): Promise<boolean> {
  const sinParadas = a.sinParadasPendientes
    ? ` AND NOT EXISTS (SELECT 1 FROM paradas_viaje p WHERE p.operacion_id = ?1 AND p.estado IN ('pendiente', 'en_parada'))`
    : '';
  // C-UN-VIAJE-UN-CONDUCTOR (17 dic 2026): solo el conductor ASIGNADO de ese viaje mueve sus pasos
  // (llegué, inicié, terminé, no se presentó) y solo el cliente DUEÑO lo cancela o pide otro. Se
  // comprueba en la MISMA sentencia que cambia el estado, no antes: un paso viejo de quien ya soltó
  // el viaje (guardado sin señal, reintentado tarde) no puede mover el viaje del conductor nuevo.
  // El sistema y soporte no tienen dueño que comprobar.
  const dueno =
    a.actor === 'conductor'
      ? ` AND (SELECT o.conductor_id FROM operaciones o WHERE o.id = ?1) = ?4`
      : a.actor === 'cliente'
        ? ` AND (SELECT o.cliente_id FROM operaciones o WHERE o.id = ?1) = ?4`
        : '';
  const cambio = db
    .prepare(
      `UPDATE viajes
          SET estado = ?2, ultimo_actor = ?3, ultimo_actor_id = ?4, ultima_clave = ?5, motivo_transicion = ?6
        WHERE operacion_id = ?1 AND estado = ?7${sinParadas}${dueno}`,
    )
    .bind(
      a.operacionId,
      a.hacia,
      a.actor,
      a.actorId,
      a.clave,
      (a.motivo ?? '').slice(0, 200),
      a.desde,
    );
  if (a.hacia === 'en_curso' && a.topeEsperaProtegidaS != null) {
    // El cierre puede coincidir con el inicio. Congelar el tope y cambiar de
    // estado en un solo lote. Si el paso se repite, changes() impide descontar dos veces.
    const tope = db
      .prepare(
        `UPDATE proteccion_llegada
      SET desde_gps=MAX(COALESCE(desde_gps,0), unixepoch()-?1)
      WHERE changes()=1 AND operacion_id=?2 AND conductor_id=?3 AND EXISTS(
        SELECT 1 FROM viajes v WHERE v.operacion_id=?2 AND v.asignado_en=proteccion_llegada.asignado_en
          AND v.estado='en_curso' AND v.ultima_clave=?4)`,
      )
      .bind(a.topeEsperaProtegidaS, a.operacionId, a.actorId, a.clave);
    const [paso] = await db.batch([cambio, tope]);
    return Boolean(paso?.meta.changes);
  }
  const r = await cambio.run();
  return Boolean(r.meta.changes);
}

type Candidato = {
  conductorId: string;
  vehiculoId: string;
  km: number;
  puntos: number;
  /** Última ubicación guardada (para el modo destino). */
  lat: number;
  lng: number;
  /** C-REOFERTA-VENCIDA: ya tuvo (y dejó vencer) esta oferta; va después de los que no la vieron. */
  visto?: boolean;
  /** C-DESPACHO-POR-RONDAS: ubicación fresca (hoy); falso = conectado con la app en el fondo. */
  fresca?: boolean;
  /**
   * C-CANDIDATOS-JUNTOS: de dónde salió. 'tiempo_real' = lo vio el canal en vivo (app abierta);
   * 'base' = conectado con ubicación fresca en la base (app en el fondo, o sin tiempo real).
   */
  fuente?: 'tiempo_real' | 'base';
  /**
   * C-DESPACHO-VISITANTE: el conductor está de visita (vive en otra base). Su elegibilidad, su saldo, su
   * vehículo y su celular se miran en `db`, la base donde vive; la oferta nace en la base del viaje.
   */
  visitante?: { celda: Celda | null; db: D1Database };
};

/** La categoría del viaje en la base del viaje (la consulta de siempre; su `?` es el id del viaje). */
const CATEGORIA_DEL_VIAJE = '(SELECT x.categoria FROM viajes x WHERE x.operacion_id = ?)';

/**
 * Las reglas de vehículo y categoría del despacho, con la categoría del viaje como expresión SQL `cat`
 * (C-CARRO-XL, C-CAMIONETA, C-CARRO-CATEGORIAS, C-CARGA, C-CARGA-REFRIGERADA, C-MOTOCARGA y C-MOTOCARRO).
 * En la base del viaje es la subconsulta de siempre; para un conductor de visita (C-DESPACHO-VISITANTE)
 * la consulta corre en SU base, donde el viaje no está, y la categoría llega como dato. Lleva un `?`
 * para PLAZAS_XL entre la primera y la segunda categoría.
 */
function reglasDeVehiculo(cat: string): string {
  return `-- C-CARRO-XL: un viaje XL solo va a un carro de 6 plazas o más.
          AND (COALESCE(${cat}, 'estandar') <> 'xl'
               OR (SELECT h.plazas FROM vehiculos h WHERE h.id = e.vehiculo_id) >= ?)
          -- C-CAMIONETA: un viaje de pasajeros (Carro) nunca va a un vehículo de carga (pick-up o camión).
          AND (e.servicio_id <> 'carro' OR EXISTS (
                SELECT 1 FROM vehiculos h WHERE h.id = e.vehiculo_id
                   AND COALESCE(h.carroceria, 'auto') IN (${CARROCERIAS_PASAJEROS.map((x) => `'${x}'`).join(', ')})))
          -- C-CARRO-CATEGORIAS: un viaje Comfort o Premium solo va a un carro de esa categoría o de una
          -- mejor; un carro mejor recibe los viajes de abajo solo si su conductor no lo apagó.
          AND (e.servicio_id <> 'carro' OR EXISTS (
                SELECT 1 FROM vehiculos h, (SELECT CASE COALESCE(${cat}, 'estandar')
                                                     WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END AS pedido) p
                 WHERE h.id = e.vehiculo_id
                   AND ((CASE h.categoria WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END) = p.pedido
                     OR ((CASE h.categoria WHEN 'premium' THEN 2 WHEN 'comfort' THEN 1 ELSE 0 END) > p.pedido
                         AND h.acepta_menores = 1))))
          -- C-CARGA: un pedido de Carga va a un vehículo de carga del tamaño pedido; uno más grande
          -- también, si su conductor no lo apagó. Nunca a uno más chico ni a un auto de pasajeros.
          AND (e.servicio_id <> 'carga' OR EXISTS (
                SELECT 1 FROM vehiculos h WHERE h.id = e.vehiculo_id
                   AND ${sqlRangoCarga('h.carroceria')} > 0
                   AND (${sqlRangoCarga('h.carroceria')} = ${sqlRangoCarga(`COALESCE(${cat}, 'pickup')`)}
                     OR (${sqlRangoCarga('h.carroceria')} > ${sqlRangoCarga(`COALESCE(${cat}, 'pickup')`)}
                         AND h.acepta_menores = 1))))
          -- C-CARGA-REFRIGERADA: la carga refrigerada solo va en un camión refrigerado (aprobado, como
          -- todo vehículo elegible); la cava seca del mismo tamaño no la recibe nunca.
          AND (e.servicio_id <> 'carga'
               OR COALESCE(${cat}, '') <> 'camion_refrigerado'
               OR EXISTS (SELECT 1 FROM vehiculos h WHERE h.id = e.vehiculo_id AND h.carroceria = 'camion_refrigerado'))
          -- C-MOTOCARGA y C-MOTOCARRO: un pedido de Motocarga va a una motocarga o a un motocarro; un
          -- viaje de Motocarro, solo a un motocarro; y ninguna de las dos de tres ruedas recibe viajes
          -- de pasajeros de Moto (la misma regla que motocargaPermite, compartido).
          AND (e.servicio_id <> '${SERVICIO_MOTOCARGA}' OR EXISTS (
                SELECT 1 FROM vehiculos h WHERE h.id = e.vehiculo_id
                   AND h.tipo = 'moto' AND h.carroceria IN ('${MOTOCARGA}', '${MOTOCARRO}')))
          AND (e.servicio_id <> '${SERVICIO_MOTOCARRO}' OR EXISTS (
                SELECT 1 FROM vehiculos h WHERE h.id = e.vehiculo_id
                   AND h.tipo = 'moto' AND h.carroceria = '${MOTOCARRO}'))
          AND (e.servicio_id <> 'moto' OR NOT EXISTS (
                SELECT 1 FROM vehiculos h WHERE h.id = e.vehiculo_id
                   AND h.tipo = 'moto' AND h.carroceria IN ('${MOTOCARGA}', '${MOTOCARRO}')))`;
}

/**
 * Conductores a quienes ofrecer una operación, del más cercano al más lejano. Primero pregunta al
 * tiempo real (Fase 2: posiciones en memoria, las más frescas); si no está configurado o falla,
 * usa la última ubicación guardada en la base (el mecanismo de siempre). En los dos casos, solo
 * quien está ELEGIBLE (servicio, zona, vehículo aprobado, documentos vigentes, habilitación,
 * preferencias, sin bloqueo) y LIBRE (sin ocupación ni oferta abierta).
 */
export async function candidatosParaOperacion(
  env: Env | undefined,
  db: D1Database,
  op: {
    id: string;
    servicioId: string;
    zonaId: string;
    lat: number;
    lng: number;
    /** C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: quién pidió (si es cuenta de prueba, el conductor de prueba sí recibe). */
    clienteId?: string | null;
    /** C-RADIO-OFERTA-PRECIO: hasta dónde se ofrece ESTE viaje ahora (sin dato, el techo absoluto). */
    radioKm?: number;
    /** C-DESPACHO-POR-RONDAS: cuánto lleva buscando (sin dato, solo la ubicación fresca). */
    minutosBuscando?: number;
  },
  hacer: typeof fetch = fetch,
): Promise<{
  candidatos: Candidato[];
  fuente: 'tiempo_real' | 'base';
  /** C-SIN-OFERTA-MOTIVO: cuántos conductores libres y elegibles quedaron más lejos que el radio. */
  fueraDelRadio: number;
}> {
  const { results } = await db
    .prepare(
      `SELECT e.conductor_id, e.vehiculo_id, e.lat, e.lng, e.puntos, unixepoch(e.ubicacion_en) AS capturada,
              EXISTS (SELECT 1 FROM ofertas_operacion w WHERE w.operacion_id = ? AND w.conductor_id = e.conductor_id) AS visto,
              (e.ubicacion_en > datetime('now', ?)) AS fresca
         FROM conductores_elegibles e
        WHERE e.servicio_id = ? AND e.zona_id = ? AND e.lat IS NOT NULL
          AND e.ubicacion_en > datetime('now', ?)
          AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = e.conductor_id)
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = e.conductor_id AND o.estado = 'ofrecida')
          AND NOT EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = e.conductor_id AND f.estado = 'ofrecida')
          -- C-REOFERTA-VENCIDA: fuera quien la rechazó o la tiene; vuelve quien la dejó vencer.
          AND ${puedeRecibirOferta('?', 'e.conductor_id')}
          ${reglasDeVehiculo(CATEGORIA_DEL_VIAJE)}
          -- C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: una cuenta de prueba en zona de prueba nunca recibe un viaje real.
          AND ${sqlPruebaSinRealesDeCliente('?')}
          -- C-REPARTO-SIN-QUIEN-PIDE: nunca quien pide el viaje, aunque esté conectado como conductor.
          AND e.conductor_id IS NOT ?`,
    )
    .bind(
      op.id,
      `-${MINUTOS_UBICACION_VIGENTE} minutes`,
      op.servicioId,
      op.zonaId,
      `-${minutosUbicacionBuscando(op.minutosBuscando ?? 0)} minutes`,
      op.id,
      op.id,
      PLAZAS_XL,
      op.id,
      op.id,
      op.id,
      // C-CARGA-REFRIGERADA
      op.id,
      // C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: el cliente del viaje (sin dato, se trata como cliente real)
      op.clienteId ?? null,
      op.clienteId ?? null,
    )
    .all<{
      conductor_id: string;
      vehiculo_id: string;
      lat: number;
      lng: number;
      puntos: number;
      capturada: number;
      visto: number;
      fresca: number;
    }>();
  const porId = new Map(results.map((r) => [r.conductor_id, r]));
  // C-DESPACHO-VISITANTE: los conductores de otro estado conectados en esta zona (sin celdas, nada).
  const visitantes = env ? await candidatosVisitantes(env, db, op) : [];
  if (!porId.size && !visitantes.length)
    return { candidatos: [], fuente: 'base', fueraDelRadio: 0 };

  const cercanos =
    env && porId.size ? await candidatosCercanos(env, op.zonaId, op.lat, op.lng, 50, hacer) : null;
  // C-CANDIDATOS-JUNTOS (15 dic 2026, Guayana; todos los países): el tiempo real solo ve a quien tiene
  // la app ABIERTA. Antes, si veía a alguien, la lista salía solo de ahí y quedaban fuera los
  // conectados con la app en el fondo (ubicación fresca en la base): en Guayana un viaje iba siempre
  // al único con la app abierta. Ahora se juntan: el km del tiempo real (más fresco) para quien lo
  // ve, el de la base para los demás, y todos por cercanía.
  const enVivo = new Map(
    (cercanos ?? [])
      .filter((c) => {
        const base = porId.get(c.c);
        if (!base || !Number.isFinite(c.km) || c.km < 0) return false;
        // Durante el despliegue gradual el servicio anterior aún responde sin hora.
        return (
          c.t == null ||
          (Number.isFinite(c.t) &&
            c.t <= Date.now() &&
            c.t >= base.capturada * 1000 &&
            c.t >= Date.now() - 120000)
        );
      })
      .map((c) => [c.c, c.km] as const),
  );
  const todos: Candidato[] = results
    .map((r): Candidato => {
      const km = enVivo.get(r.conductor_id);
      return {
        conductorId: r.conductor_id,
        vehiculoId: r.vehiculo_id,
        km: km ?? distanciaKm({ lat: r.lat, lng: r.lng }, { lat: op.lat, lng: op.lng }),
        puntos: r.puntos,
        lat: Number(r.lat),
        lng: Number(r.lng),
        visto: r.visto === 1,
        // C-DESPACHO-POR-RONDAS: «fresco» = ubicación de hoy en la base, o visto por el tiempo real.
        fresca: km != null || r.fresca === 1,
        fuente: km == null ? ('base' as const) : ('tiempo_real' as const),
      };
    })
    .concat(visitantes);
  const alcance = Math.min(op.radioKm ?? KM_MAXIMO_OFERTA, KM_MAXIMO_OFERTA);
  const lista = todos
    // C-RADIO-OFERTA-PRECIO: nunca más lejos que el radio de este viaje (y nunca que el techo absoluto).
    .filter((c) => c.km <= alcance)
    // C-REOFERTA-VENCIDA: primero quien no la vio; dentro, los de ubicación fresca antes que los de la
    // app en el fondo (C-DESPACHO-POR-RONDAS), y después por cercanía y por puntos.
    .sort(
      (a, b) =>
        Number(a.visto) - Number(b.visto) ||
        Number(b.fresca) - Number(a.fresca) ||
        a.km - b.km ||
        b.puntos - a.puntos,
    );
  return {
    candidatos: lista,
    fuente: enVivo.size ? 'tiempo_real' : 'base',
    fueraDelRadio: todos.length - lista.length,
  };
}

/**
 * C-DESPACHO-VISITANTE (18 dic 2026) — Venezuela y todos. Los conductores que viven en otra base y están
 * conectados en la zona de esta operación (la visita anotada en la central). Cada uno se mira en SU base
 * con la misma vista de elegibilidad y las mismas reglas (libre, ubicación fresca, servicio, vehículo y
 * categoría); la categoría del viaje va como dato porque allí el viaje no existe. Y en la base del viaje,
 * que no esté ocupado ni con otra oferta abierta, y que pueda recibir esta (C-REOFERTA-VENCIDA). Sin
 * celdas encendidas no lee nada; si algo falla, el despacho sigue con los del lugar.
 */
async function candidatosVisitantes(
  env: Env,
  db: D1Database,
  op: {
    id: string;
    servicioId: string;
    zonaId: string;
    lat: number;
    lng: number;
    clienteId?: string | null;
    minutosBuscando?: number;
  },
): Promise<Candidato[]> {
  try {
    const grupos = await visitantesDeLaZona(env, op.zonaId);
    if (!grupos.length) return [];
    const viaje = await db
      .prepare('SELECT categoria FROM viajes WHERE operacion_id = ?')
      .bind(op.id)
      .first<{ categoria: string | null }>();
    const fuera: Candidato[] = [];
    for (const g of grupos) {
      const { results } = await g.db
        .prepare(
          `WITH viaje_x AS (SELECT ? AS categoria)
           SELECT e.conductor_id, e.vehiculo_id, e.lat, e.lng, e.puntos,
                  (e.ubicacion_en > datetime('now', ?)) AS fresca
             FROM conductores_elegibles e
            WHERE e.conductor_id IN (SELECT value FROM json_each(?))
              AND e.servicio_id = ? AND e.zona_id = ? AND e.lat IS NOT NULL
              AND e.ubicacion_en > datetime('now', ?)
              AND EXISTS (SELECT 1 FROM usuarios r WHERE r.id = e.conductor_id AND r.clave_hash <> '!reflejo')
              AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = e.conductor_id)
              AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = e.conductor_id AND o.estado = 'ofrecida')
              AND NOT EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = e.conductor_id AND f.estado = 'ofrecida')
              ${reglasDeVehiculo('(SELECT categoria FROM viaje_x)')}
              -- C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: tampoco un visitante de prueba recibe un viaje real (el
              -- cliente vive en la base del viaje: aquí no aparece, y se trata como cliente real).
              AND ${sqlPruebaSinRealesDeCliente('?')}
              -- C-REPARTO-SIN-QUIEN-PIDE: su cuenta es la misma en todas las bases.
              AND e.conductor_id IS NOT ?`,
        )
        .bind(
          viaje?.categoria ?? null,
          `-${MINUTOS_UBICACION_VIGENTE} minutes`,
          JSON.stringify(g.ids),
          op.servicioId,
          op.zonaId,
          `-${minutosUbicacionBuscando(op.minutosBuscando ?? 0)} minutes`,
          PLAZAS_XL,
          op.clienteId ?? null,
          op.clienteId ?? null,
        )
        .all<{
          conductor_id: string;
          vehiculo_id: string;
          lat: number;
          lng: number;
          puntos: number;
          fresca: number;
        }>();
      if (!results.length) continue;
      // En la base del viaje: libre aquí también, y que pueda recibir esta oferta.
      const { results: aqui } = await db
        .prepare(
          `SELECT j.value AS id,
                  EXISTS (SELECT 1 FROM ofertas_operacion w WHERE w.operacion_id = ?1 AND w.conductor_id = j.value) AS visto
             FROM json_each(?2) j
            WHERE NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = j.value)
              AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = j.value AND o.estado = 'ofrecida')
              AND ${puedeRecibirOferta('?1', 'j.value')}`,
        )
        .bind(op.id, JSON.stringify(results.map((r) => r.conductor_id)))
        .all<{ id: string; visto: number }>();
      const libres = new Map(aqui.map((r) => [r.id, r.visto === 1]));
      for (const r of results) {
        const visto = libres.get(r.conductor_id);
        if (visto === undefined) continue;
        fuera.push({
          conductorId: r.conductor_id,
          vehiculoId: r.vehiculo_id,
          km: distanciaKm({ lat: r.lat, lng: r.lng }, { lat: op.lat, lng: op.lng }),
          puntos: r.puntos,
          lat: Number(r.lat),
          lng: Number(r.lng),
          visto,
          fresca: r.fresca === 1,
          fuente: 'base',
          visitante: { celda: g.casa, db: g.db },
        });
      }
    }
    return fuera;
  } catch (e) {
    console.error('operaciones: candidatos de visita', op.id, e);
    return [];
  }
}

/**
 * C-SIN-OFERTA-MOTIVO (18 dic 2026, lanzamiento de Valencia: 12 de 17 pedidos los canceló el pasajero y
 * nadie sabía si no había conductores cerca, si no tenían saldo, si tenían la app vieja o si estaban
 * bloqueados). Guarda en el rastro del viaje (`eventos_operacion`, tipo `sin_oferta`) el motivo por el
 * que una vuelta del reparto no le ofreció el viaje a nadie. Solo escribe CUANDO EL MOTIVO CAMBIA (una
 * sola sentencia compara con el último), nunca una fila por minuto: mirar no escribe. Nunca lanza.
 * Motivos: `nadie_en_el_radio` (ni un conductor conectado de ese servicio en el radio; `fueraDelRadio`
 * dice cuántos había más lejos); si los había pero ninguno servía, por qué (C-REPARTO-SIN-ESPERAS,
 * `motivosDeLosCercanos`); o la razón que más descartó: `sin_saldo`,
 * `app_vieja`, `bloqueado`, `ya_ofrecido`, `vehiculo`, `sin_pago_movil`, `no_apuntado`, `modo_destino`,
 * `oferta_no_creada` (C-REPARTO-SIN-QUIEN-PIDE: se le intentó ofrecer y la base no guardó la oferta).
 */
export async function guardarMotivoSinOferta(
  db: D1Database,
  operacionId: string,
  d: {
    candidatos: number;
    fueraDelRadio: number;
    descartes: Record<string, number>;
    radioKm: number;
    topeKm: number;
    minutos: number;
    ubicacionMin: number;
    /** C-REPARTO-SIN-ESPERAS: el viaje, para contar por qué no sirvió ninguno de los cercanos. */
    cerca?: ViajeSinCandidatos;
    /** C-REPARTO-SIN-ESPERAS: lo que dijo el fallo, si el reparto de este viaje falló. */
    error?: string;
  },
): Promise<void> {
  const { cerca, ...datos } = d;
  try {
    if (d.candidatos === 0 && cerca) {
      if (!tocaContarCercanos(db, operacionId)) return;
      datos.descartes = await motivosDeLosCercanos(
        db,
        operacionId,
        cerca,
        d.radioKm,
        d.ubicacionMin,
      );
    }
    const motivo =
      Object.entries(datos.descartes).sort((a, b) => b[1] - a[1])[0]?.[0] ??
      (d.candidatos === 0 ? 'nadie_en_el_radio' : 'sin_motivo');
    await db
      .prepare(
        `INSERT INTO eventos_operacion (operacion_id, tipo, actor_rol, datos_json)
         SELECT ?1, 'sin_oferta', 'sistema', ?2
          WHERE COALESCE((SELECT json_extract(e.datos_json, '$.motivo') FROM eventos_operacion e
                           WHERE e.operacion_id = ?1 AND e.tipo = 'sin_oferta'
                           ORDER BY e.id DESC LIMIT 1), '') <> ?3`,
      )
      .bind(operacionId, JSON.stringify({ motivo, ...datos }), motivo)
      .run();
  } catch (e) {
    console.error('operaciones: motivo sin oferta', operacionId, e);
  }
}

type ViajeSinCandidatos = {
  servicioId: string;
  zonaId: string;
  lat: number;
  lng: number;
  clienteId: string | null;
};

/** Cada cuánto se vuelve a contar, por viaje y por servidor: el sondeo pregunta cada pocos segundos. */
const CONTAR_CERCANOS_CADA_MS = 60_000;
const cercanosContados = new WeakMap<D1Database, Map<string, number>>();

function tocaContarCercanos(db: D1Database, operacionId: string, ahora = Date.now()): boolean {
  const de = cercanosContados.get(baseReal(db)) ?? new Map<string, number>();
  cercanosContados.set(baseReal(db), de);
  for (const [id, t] of de) if (ahora - t >= CONTAR_CERCANOS_CADA_MS) de.delete(id);
  if (de.has(operacionId)) return false;
  de.set(operacionId, ahora);
  return true;
}

/**
 * C-REPARTO-SIN-ESPERAS: a quiénes no se les pudo guardar la oferta de cada viaje (por servidor, unos
 * minutos). Solo cambia el orden: van después de los que todavía no se probaron.
 */
const OLVIDAR_NO_CREADAS_MS = 5 * 60_000;
const noCreadas = new WeakMap<D1Database, Map<string, { desde: number; ids: Set<string> }>>();

function sinOfertaGuardada(db: D1Database, operacionId: string, ahora = Date.now()): Set<string> {
  const de = noCreadas.get(baseReal(db)) ?? new Map<string, { desde: number; ids: Set<string> }>();
  noCreadas.set(baseReal(db), de);
  for (const [id, v] of de) if (ahora - v.desde >= OLVIDAR_NO_CREADAS_MS) de.delete(id);
  const suyo = de.get(operacionId) ?? { desde: ahora, ids: new Set<string>() };
  de.set(operacionId, suyo);
  return suyo.ids;
}

/** La consulta de `motivosDeLosCercanos` (aparte, para comprobar que no recorre la tabla entera). */
export const MOTIVOS_DE_LOS_CERCANOS_SQL = `SELECT d.lat, d.lng,
              CASE
                WHEN d.zona_id IS NOT ?2 THEN 'otra_zona'
                WHEN NOT EXISTS (SELECT 1 FROM conductores_elegibles e
                                  WHERE e.conductor_id = d.usuario_id AND e.servicio_id = ?1) THEN 'sin_papeles'
                WHEN EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = d.usuario_id) THEN 'ocupado'
                WHEN EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = d.usuario_id AND o.estado = 'ofrecida')
                  OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = d.usuario_id AND f.estado = 'ofrecida')
                  THEN 'con_otra_oferta'
                WHEN d.ubicacion_en <= datetime('now', ?8) THEN 'ubicacion_vieja'
                WHEN EXISTS (SELECT 1 FROM ofertas_operacion y WHERE y.operacion_id = ?9 AND y.conductor_id = d.usuario_id)
                  THEN 'ya_la_tuvo'
                ELSE 'otro_motivo'
              END AS motivo
         FROM repartidores d
         JOIN preferencias_servicio p ON p.conductor_id = d.usuario_id AND p.servicio_id = ?1 AND p.activa = 1
        -- Por el índice de los conectados con ubicación (nunca la tabla entera); el de más de un día
        -- sin mandar su ubicación ya no cuenta como alguien que está cerca.
        WHERE d.conectado = 1 AND d.ubicacion_en > datetime('now', '-1 day')
          AND d.lat BETWEEN ?3 AND ?4 AND d.lng BETWEEN ?5 AND ?6
          AND d.usuario_id IS NOT ?7
        LIMIT 60`;

/**
 * C-REPARTO-SIN-ESPERAS (28 dic 2026): sin ningún candidato, por qué no sirvió cada conductor CONECTADO
 * de ese servicio que está cerca de la recogida. Antes todo eso se guardaba como «nadie en el radio» y no
 * se sabía si faltaban conductores o si los había y algo los frenaba. Cada uno cuenta una vez, con lo
 * primero que lo deja fuera: `otra_zona`, `sin_papeles` (no está habilitado hoy: documentos, vehículo,
 * habilitación o bloqueo), `ocupado`, `con_otra_oferta`, `ubicacion_vieja`, `ya_la_tuvo` (la rechazó o
 * llegó a su tope de ofertas de este viaje) u `otro_motivo` (lo demás: su vehículo no lleva esta
 * categoría, es una cuenta de prueba ante un viaje real…). Solo lee.
 */
async function motivosDeLosCercanos(
  db: D1Database,
  operacionId: string,
  v: ViajeSinCandidatos,
  km: number,
  ubicacionMin: number,
): Promise<Record<string, number>> {
  const dLat = km / 111;
  const dLng = km / (111 * Math.max(0.1, Math.cos((v.lat * Math.PI) / 180)));
  const { results } = await db
    .prepare(MOTIVOS_DE_LOS_CERCANOS_SQL)
    .bind(
      v.servicioId,
      v.zonaId,
      v.lat - dLat,
      v.lat + dLat,
      v.lng - dLng,
      v.lng + dLng,
      v.clienteId,
      `-${ubicacionMin} minutes`,
      operacionId,
    )
    .all<{ lat: number; lng: number; motivo: string }>();
  const cuenta = new Map<string, number>();
  for (const r of results)
    if (distanciaKm({ lat: Number(r.lat), lng: Number(r.lng) }, v) <= km)
      cuenta.set(r.motivo, (cuenta.get(r.motivo) ?? 0) + 1);
  return Object.fromEntries(cuenta);
}

/** C-REPARTO-SIN-ESPERAS: el reparto de este viaje falló y queda escrito (una vez, si no cambia). */
async function anotarFalloDelReparto(db: D1Database, operacionId: string, error: unknown) {
  if (!(await sigueSinOferta(db, operacionId).catch(() => false))) return;
  await guardarMotivoSinOferta(db, operacionId, {
    candidatos: 0,
    fueraDelRadio: 0,
    descartes: { fallo_del_reparto: 1 },
    radioKm: 0,
    topeKm: 0,
    minutos: 0,
    ubicacionMin: 0,
    error: String((error as { message?: string })?.message ?? error).slice(0, 200),
  });
}

/** C-REPARTO-SIN-ESPERAS: de a cuántos conductores se miran los filtros (la base admite cien parámetros). */
export const CANDIDATOS_POR_TANDA = 40;
const enTandas = (lista: Candidato[]): Candidato[][] =>
  Array.from({ length: Math.ceil(lista.length / CANDIDATOS_POR_TANDA) }, (_, i) =>
    lista.slice(i * CANDIDATOS_POR_TANDA, (i + 1) * CANDIDATOS_POR_TANDA),
  );

/** C-REPARTO-SIN-QUIEN-PIDE: a cuántos conductores se intenta ofrecer un viaje en la misma vuelta. */
const PRUEBAS_POR_VUELTA = 5;

/** ¿El viaje sigue buscando y nadie lo tiene ofrecido? Una lectura por la clave del viaje. */
async function sigueSinOferta(db: D1Database, operacionId: string): Promise<boolean> {
  return (
    (await db
      .prepare(
        `SELECT 1 AS si FROM operaciones WHERE id = ?1 AND estado_general = 'buscando'
            AND NOT EXISTS (SELECT 1 FROM ofertas_operacion WHERE operacion_id = ?1 AND estado = 'ofrecida')`,
      )
      .bind(operacionId)
      .first()) != null
  );
}

/**
 * C-DESPACHO-VISITANTE: corre `pedir` en la base donde vive cada candidato (la del viaje, o la suya si
 * está de visita) y junta lo que devuelve. Sin visitantes es una sola llamada, la de siempre.
 */
async function enSuBase<R>(
  db: D1Database,
  candidatos: Candidato[],
  pedir: (db: D1Database, cs: Candidato[]) => Promise<R>,
  juntar: (partes: R[]) => R,
): Promise<R> {
  if (!candidatos.some((c) => c.visitante)) return pedir(db, candidatos);
  const grupos = new Map<D1Database, Candidato[]>();
  for (const c of candidatos) {
    const b = c.visitante?.db ?? db;
    grupos.set(b, [...(grupos.get(b) ?? []), c]);
  }
  return juntar(await Promise.all([...grupos].map(([b, cs]) => pedir(b, cs))));
}
const unirConjuntos = <T>(partes: Set<T>[]) => new Set(partes.flatMap((p) => [...p]));
const unirMapas = <K, V>(partes: Map<K, V>[]) => new Map(partes.flatMap((p) => [...p]));

/**
 * De estos conductores, los que NO pueden pagar `comision` (una sola consulta). C-CREDITO-CONDUCTOR:
 * cuenta su saldo, sus ganancias en la app y el crédito de su ciudad (la misma regla que al aceptar).
 */
export async function sinSaldoPara(
  db: D1Database,
  ids: string[],
  pais: string,
  moneda: string,
  comision: number,
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const poder = await poderParaComision(db, ids, pais, moneda);
  // C-PROMO-CONDUCTOR-FUNDADOR: en sus días sin cobro (Bronce) Divoox no le cobra nada: recibe viajes
  // aunque su prepago esté en cero (no tiene que recargar).
  const { results: libres } = await db
    .prepare(
      `SELECT conductor_id FROM fundador_conductores WHERE conductor_id IN (${ids.map(() => '?').join(',')})
          AND sin_cobro_desde <= datetime('now') AND sin_cobro_hasta > datetime('now')`,
    )
    .bind(...ids)
    .all<{ conductor_id: string }>();
  const sinCobro = new Set(libres.map((r) => r.conductor_id));
  return new Set(ids.filter((id) => !sinCobro.has(id) && (poder.get(id) ?? 0) < comision));
}

/** De estos conductores, los que tienen una cuenta de pago móvil activa en ese país. */
export async function conductoresConPagoMovil(
  db: D1Database,
  ids: string[],
  pais: string,
  /** C-PAGO-A-CELULAR: el método del viaje (pago móvil, Yape o Plin; Yape y Plin se reciben entre sí). */
  metodo: string = 'pago_movil',
): Promise<Set<string>> {
  const tipos = cuentasQueReciben(metodo);
  if (!ids.length || !tipos.length) return new Set();
  const { results } = await db
    .prepare(
      `SELECT DISTINCT k.usuario_id FROM cuentas_cobro k WHERE k.tipo IN (${tipos.map(() => '?').join(',')})
          AND k.pais = ? AND k.usuario_id IN (${ids.map(() => '?').join(',')})
          AND ${cuentaCobroVigenteSql('k')}`,
    )
    .bind(...tipos, pais, ...ids)
    .all<{ usuario_id: string }>();
  return new Set(results.map((r) => r.usuario_id));
}

/**
 * C-PAGO-MOVIL-DISPONIBLE (25 nov 2026, Venezuela): ¿hay en la zona AL MENOS UN conductor que podría
 * tomar un viaje de este servicio (elegible: habilitado, con su vehículo y papeles, conectado con
 * ubicación reciente) y que tenga cargada su cuenta para recibir `metodo`? Es el mismo filtro del
 * despacho (`conductoresConPagoMovil`) en UNA lectura con LIMIT 1, para la cotización: si no hay
 * nadie, la pantalla de pago apaga la opción en vez de dejar pedir un viaje que nadie puede tomar.
 * No mira si está ocupado ahora: un conductor ocupado se libera en minutos.
 */
export async function hayConductorQueRecibe(
  db: D1Database,
  p: { servicioId: string; zonaId: string; pais: string; metodo: string },
): Promise<boolean> {
  const tipos = cuentasQueReciben(p.metodo);
  if (!tipos.length || !p.pais) return false;
  const f = await db
    .prepare(
      `SELECT 1 FROM conductores_elegibles e
        WHERE e.servicio_id = ? AND e.zona_id = ? AND e.lat IS NOT NULL
          AND e.ubicacion_en > datetime('now', ?)
          AND EXISTS (SELECT 1 FROM cuentas_cobro k WHERE k.usuario_id = e.conductor_id
                AND k.tipo IN (${tipos.map(() => '?').join(',')}) AND k.pais = ?
                AND ${cuentaCobroVigenteSql('k')})
        LIMIT 1`,
    )
    .bind(p.servicioId, p.zonaId, `-${MINUTOS_UBICACION_VIGENTE} minutes`, ...tipos, p.pais)
    .first();
  return f != null;
}

/**
 * Tarea del reloj (cada minuto): vence ofertas viejas, ofrece cada operación que busca a su mejor
 * candidato, y devuelve a «buscando» los viajes asignados cuyo conductor perdió la señal.
 * En producción no hay operaciones: no hace nada.
 */
/** C-VIAJE-PROGRAMADO: el aviso al pasajero cuando su viaje reservado se queda sin conductor. */
async function avisarProgramadoSinConductor(
  env: Env,
  db: D1Database,
  operacionId: string,
  clienteId: string,
) {
  await notificar(env, db, { id: clienteId, app: 'cliente' }, (i) => ({
    ...(i === 'en'
      ? {
          titulo: 'No driver for your scheduled ride',
          cuerpo: 'We couldn’t find a driver in time. It was canceled at no charge.',
        }
      : {
          titulo: 'No hubo conductor para tu viaje programado',
          cuerpo: 'No encontramos conductor a tiempo. Se canceló sin cargo.',
        }),
    datos: { tipo: 'viaje', viajeId: operacionId },
  })).catch((e: unknown) => console.error('viajes programados: aviso sin conductor', e));
}

/** C-ENVIO-TAMANO: el vehículo activo de cada candidato (tipo y si la moto lleva cajón). */
async function vehiculosActivos(db: D1Database, conductores: string[]) {
  const mapa = new Map<string, { tipo: string; conCajon: boolean; carroceria: string | null }>();
  if (!conductores.length) return mapa;
  // C-MOTOCARGA y C-MOTOCARRO: con la carrocería, para que lleven paquetes grandes.
  const { results } = await db
    .prepare(
      `SELECT r.usuario_id, v.tipo, v.con_cajon, v.carroceria FROM repartidores r JOIN vehiculos v ON v.id = r.vehiculo_activo_id
        WHERE r.usuario_id IN (${conductores.map(() => '?').join(',')})`,
    )
    .bind(...conductores)
    .all<{ usuario_id: string; tipo: string; con_cajon: number; carroceria: string | null }>();
  for (const f of results)
    mapa.set(f.usuario_id, { tipo: f.tipo, conCajon: f.con_cajon === 1, carroceria: f.carroceria });
  return mapa;
}

/** C-VIAJES-FIJOS: de estos vehículos, los que aceptan llevar menores. */
async function vehiculosConMenores(db: D1Database, vehiculos: string[]): Promise<Set<string>> {
  if (!vehiculos.length) return new Set();
  const { results } = await db
    .prepare(
      `SELECT id FROM vehiculos WHERE lleva_menores = 1 AND id IN (${vehiculos.map(() => '?').join(',')})`,
    )
    .bind(...vehiculos)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/**
 * Minutos de ubicación que le valen al conductor de confianza (puede tener la app en segundo plano).
 * C-CONECTADO-REAL: nunca más que la regla de «conectado» (antes 10: se le ofrecía a un fantasma).
 */
const MINUTOS_UBICACION_CONFIANZA = MINUTOS_CONECTADO_SIN_UBICACION;

type OpConfianza = {
  id: string;
  servicio_id: string;
  zona_id: string;
  cliente_id: string;
  origen_lat: number;
  origen_lng: number;
  total: number | null;
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio del pasajero (ya sumada en `total`). */
  tarifa_servicio: number;
  /** C-ESPERA-PUNTOS: lo que pagaron los puntos del pasajero (sale de la comisión de Divoox). */
  puntos_monto?: number;
  moneda: string | null;
  pais: string | null;
  metodo_pago: string | null;
  tamano: TamanoPaquete | null;
  conductor_preferido_id: string | null;
  programado_para: string | null;
  menor_nombre: string | null;
  /**
   * C-VIAJE-DIRECTO: 1 = pedido directo por código, el pasajero todavía no sabe que pasó a otros;
   * 0 = directo ya avisado; null = no es directo.
   */
  directo?: number | null;
};

/**
 * C-CONDUCTOR-CONFIANZA (16 nov 2026, todos los países): el turno del conductor de confianza.
 * - «ofrecida»: se le acaba de ofrecer, solo a él, por un minuto.
 * - «esperar»: no está libre ahora, pero es un viaje programado o fijo y todavía falta para la hora:
 *   se le guarda hasta 5 minutos antes (nadie más lo ve).
 * - «libre»: ya se le ofreció (lo rechazó o se le venció), o no está y es para ya: pasa a los demás.
 * Copiado de Uber (favorito primero en los programados; si no acepta, pasa a otros sin castigo) [DOC].
 */
export async function turnoDeConfianza(
  env: Env | undefined,
  db: D1Database,
  op: OpConfianza,
  bloqueadas: Map<string, Set<string>>,
  yaOfrecidos: Set<string>,
  hacer: typeof fetch = fetch,
): Promise<'ofrecida' | 'esperar' | 'libre'> {
  const turno = await turnoExclusivo(env, db, op, bloqueadas, yaOfrecidos, hacer);
  // C-VIAJE-DIRECTO: el conductor elegido por su código no lo tomó (o ya no estaba libre): pasa a
  // los demás y el pasajero lo sabe, una vez.
  if (turno === 'libre' && op.directo === 1)
    await avisarDirectoNoTomado(env, db, op.id, op.cliente_id).catch((e: unknown) =>
      console.error('viaje directo: aviso al pasar a otros', op.id, e),
    );
  return turno;
}

async function turnoExclusivo(
  env: Env | undefined,
  db: D1Database,
  op: OpConfianza,
  bloqueadas: Map<string, Set<string>>,
  yaOfrecidos: Set<string>,
  hacer: typeof fetch,
): Promise<'ofrecida' | 'esperar' | 'libre'> {
  const pref = op.conductor_preferido_id;
  // C-REPARTO-SIN-QUIEN-PIDE: nadie es su propio conductor de confianza: pasa a los demás.
  if (!pref || pref === op.cliente_id) return 'libre';
  const ya = await db
    .prepare('SELECT 1 FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?')
    .bind(op.id, pref)
    .first();
  if (ya) return 'libre';
  const hora = op.programado_para ? new Date(`${op.programado_para.replace(' ', 'T')}Z`) : null;
  const guardar =
    hora != null && hora.getTime() - Date.now() > CONFIANZA.guardarHastaMinAntes * 60_000;
  const noEsta = guardar ? 'esperar' : 'libre';
  if (yaOfrecidos.has(pref) || bloqueadas.get(op.cliente_id)?.has(pref)) return noEsta;
  // Elegible para este servicio y ciudad, con señal reciente y libre (sin ocupación ni oferta abierta).
  const e = await db
    .prepare(
      `SELECT e.conductor_id, e.vehiculo_id, e.lat, e.lng, h.lleva_menores FROM conductores_elegibles e
         JOIN vehiculos h ON h.id = e.vehiculo_id
        WHERE e.conductor_id = ?1 AND e.servicio_id = ?2 AND e.zona_id = ?3 AND e.lat IS NOT NULL
          AND e.ubicacion_en > datetime('now', ?4)
          AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = ?1)
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = ?1 AND o.estado = 'ofrecida')
          AND NOT EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = ?1 AND f.estado = 'ofrecida')
          AND ${sqlPruebaSinRealesDeCliente('?5')}
        LIMIT 1`,
    )
    .bind(
      pref,
      op.servicio_id,
      op.zona_id,
      `-${MINUTOS_UBICACION_CONFIANZA} minutes`,
      op.cliente_id,
    )
    .first<{
      conductor_id: string;
      vehiculo_id: string;
      lat: number;
      lng: number;
      lleva_menores: number;
    }>();
  if (!e) return noEsta;
  if (op.menor_nombre && e.lleva_menores !== 1) return 'libre';
  const km = distanciaKm({ lat: e.lat, lng: e.lng }, { lat: op.origen_lat, lng: op.origen_lng });
  if (km > CONFIANZA.kmMaximo) return noEsta;
  if (op.tamano === 'mediano' || op.tamano === 'grande') {
    const v = (await vehiculosActivos(db, [pref])).get(pref);
    if (!v || !vehiculoLlevaPaquete(op.tamano, v)) return 'libre';
  }
  const comisionEntera =
    op.total != null && op.moneda && op.pais
      ? ((
          await conComisionFlota(
            db,
            pref,
            op.total - Number(op.tarifa_servicio ?? 0),
            // C-FLOTA-REGIMEN: si es de una flota, lo que ve es con su 15 %.
            await comisionConductor(db, {
              servicio: SERVICIO_FINANCIERO.get(op.servicio_id) ?? 'ride',
              pais: op.pais,
              ciudad: op.zona_id,
              moneda: op.moneda,
              // C-QUIEN-PAGA-VIAJES: la comisión, sobre el precio del viaje (sin la tarifa de servicio).
              valor: op.total - Number(op.tarifa_servicio ?? 0),
            }).catch(() => null),
          ).catch(() => null)
        )?.monto ?? 0)
      : 0;
  // C-ESPERA-PUNTOS: lo que pagaron los puntos del pasajero sale de la comisión de Divoox.
  const comision = Math.max(0, comisionEntera - Number(op.puntos_monto ?? 0));
  if (comision > 0 && op.pais && op.moneda) {
    const sin = await sinSaldoPara(db, [pref], op.pais, op.moneda, comision);
    if (sin.has(pref)) return noEsta;
  }
  if (esPagoACelular(op.metodo_pago) && op.pais) {
    const con = await conductoresConPagoMovil(db, [pref], op.pais, op.metodo_pago);
    if (!con.has(pref)) return 'libre';
  }
  const r = await db
    .prepare(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, ganancia_centavos, km)
       SELECT ?1, ?2, ?3, 'ofrecida', datetime('now', ?4), ?5, ?6
        WHERE NOT EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?2)
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion WHERE conductor_id = ?2 AND estado = 'ofrecida')
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion WHERE operacion_id = ?1 AND estado = 'ofrecida')
          AND EXISTS (SELECT 1 FROM operaciones WHERE id = ?1 AND estado_general = 'buscando')
       ON CONFLICT(operacion_id, conductor_id) DO NOTHING`,
    )
    .bind(
      op.id,
      pref,
      e.vehiculo_id,
      `+${CONFIANZA.segundosOfertaExclusiva} seconds`,
      Math.max(0, (op.total ?? 0) - comision),
      Number.isFinite(km) ? km : null,
    )
    .run();
  if (!r.meta.changes) return noEsta;
  yaOfrecidos.add(pref);
  if (env) {
    await avisarTiempoReal(
      env,
      op.zona_id,
      [
        {
          id: `oferta-op:${op.id}:${pref}`,
          para: { usuarios: [pref] },
          datos: {
            tipo: 'oferta_operacion',
            operacionId: op.id,
            km,
            fuente: op.directo != null ? 'directo' : 'confianza',
          },
        },
      ],
      hacer,
    );
    // Un aviso al teléfono también: puede tener la app en segundo plano. C-CLIENTE-FIJO-ROTULO: el
    // título dice quién es («Cliente fijo: Marta»), para que le dé prioridad de un vistazo.
    const cliente = await db
      .prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(op.cliente_id)
      .first<{ nombre: string | null }>()
      .catch(() => null);
    const nombre = primerNombre(cliente?.nombre);
    await notificar(env, db, { id: pref, app: 'repartidor' }, (i) => ({
      // C-VIAJE-DIRECTO: el pasajero que tiene al lado lo pidió con su código.
      ...(op.directo != null ? avisoViajeDirecto(i, nombre) : avisoClienteFijo(i, nombre)),
      sonido: 'oferta.wav',
      oferta: true,
      // C-OFERTA-NO-DISPONIBLE: pasado su minuto, el aviso ya no se entrega.
      vigenciaSegundos: CONFIANZA.segundosOfertaExclusiva,
      datos: { tipo: 'oferta_operacion', operacionId: op.id, clienteFijo: '1' },
    })).catch((x: unknown) => console.error('confianza: aviso al conductor', x));
  }
  return 'ofrecida';
}

/** El primer nombre de una persona (lo que ve el conductor de su cliente fijo). */
export function primerNombre(nombre: string | null | undefined) {
  return (nombre ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * C-CLIENTE-FIJO-ROTULO (24 nov 2026, primera carrera real; todos los países): el aviso de la oferta
 * exclusiva al conductor de confianza dice en el título que es su cliente fijo y quién.
 */
export function avisoClienteFijo(idioma: string, nombre: string) {
  return idioma === 'en'
    ? {
        titulo: nombre ? `Regular rider: ${nombre}` : 'Your regular rider requested you',
        cuerpo: 'You have 1 minute to accept before it goes to other drivers.',
      }
    : {
        titulo: nombre ? `Cliente fijo: ${nombre}` : 'Tu cliente fijo te pidió un viaje',
        cuerpo: 'Tienes 1 minuto para aceptarlo antes de que pase a otros conductores.',
      };
}

/**
 * C-VIAJE-DIRECTO (17 dic 2026, todos los países): el aviso de la oferta que el pasajero le pidió
 * directo con su código (lo tiene al lado: la fila de taxis).
 */
export function avisoViajeDirecto(idioma: string, nombre: string) {
  return idioma === 'en'
    ? {
        titulo: nombre ? `Direct ride: ${nombre}` : 'A rider requested you with your code',
        cuerpo:
          'They chose you with your code. You have 1 minute to accept before it goes to other drivers.',
      }
    : {
        titulo: nombre ? `Viaje directo: ${nombre}` : 'Un pasajero te pidió con tu código',
        cuerpo:
          'Te eligió con tu código. Tienes 1 minuto para aceptarlo antes de que pase a otros conductores.',
      };
}

/** C-OFERTA-AVISO: el aviso al celular de una oferta de viaje o envío, en el idioma del conductor. */
export function avisoOfertaOperacion(
  idioma: string,
  servicio: string,
  ganancia: number,
  moneda: string,
  km: number,
  operacionId = '',
  /** C-OFERTA-SEGUNDOS-PANEL: lo que dura ESTA oferta (tiempoOferta.ts, Configuración). */
  segundos: number = SEGUNDOS_OFERTA_OPERACION,
) {
  const en = idioma === 'en';
  const pago = formatearMonto(Math.round(ganancia), moneda, en ? 'en' : 'es');
  const distancia = Number.isFinite(km) ? km.toFixed(1) : null;
  const envio = esServicioDeEnvio(servicio);
  return {
    titulo: en
      ? `${envio ? 'New delivery' : 'New ride'}: ${pago}`
      : `${envio ? 'Envío nuevo' : 'Viaje nuevo'}: ${pago}`,
    cuerpo: en
      ? `${distancia ? `${distancia} km from you. ` : ''}You have ${segundos} seconds to accept it in the app.`
      : `${distancia ? `A ${distancia} km de ti. ` : ''}Tienes ${segundos} segundos para aceptarlo en la app.`,
    sonido: 'oferta.wav',
    oferta: true,
    // C-OFERTA-NO-DISPONIBLE (8 dic 2026, Guayana): el aviso lleva su viaje, para que la campana y el
    // toque digan si sigue disponible, y dura lo que la oferta: si llega tarde, no se entrega.
    vigenciaSegundos: segundos,
    datos: (operacionId
      ? { tipo: 'oferta_operacion', operacionId }
      : { tipo: 'oferta_operacion' }) as Record<string, string>,
  };
}

/**
 * C-TURNO-REPARTO: qué viajes en espera mira esta vuelta (los que la dispararon, por turnos entre
 * ciudades y una ventana que avanza sola). Solo lee el índice de los que buscan, con su punto de
 * recogida para la cercanía, y el interruptor en la misma consulta (cero llamadas de más).
 */
export async function viajesDeLaVuelta(db: D1Database, turno: Turno = {}): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.zona_id AS zona, o.servicio_id AS servicio, o.creado_en AS desde,
              v.origen_lat AS lat, v.origen_lng AS lng,
              (SELECT valor FROM config WHERE clave = ?1) AS turnos
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.estado_general = 'buscando'
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id AND f.estado = 'ofrecida')`,
    )
    .bind(CLAVE_REPARTO_TURNOS)
    .all<EnEspera & { turnos: string | null }>();
  return elegirTurno(results, { ...turno, modo: modoDeReparto(results[0]?.turnos) });
}

export async function repartirOperaciones(
  env: Env | undefined,
  db: D1Database,
  hacer: typeof fetch = fetch,
  /** C-TURNO-REPARTO: los viajes que dispararon esta vuelta van primero. */
  turno: Turno = {},
) {
  const { results: vencieron } = await db
    .prepare(
      "UPDATE ofertas_operacion SET estado = 'vencida', respondida_en = datetime('now') WHERE estado = 'ofrecida' AND expira_en <= datetime('now') RETURNING conductor_id",
    )
    .all<{ conductor_id: string }>();
  // C-OFERTAS-SIN-RESPUESTA: con 3 ofertas seguidas vencidas sin respuesta, desconectado y avisado
  // (su app no suena o no está mirando). Nunca frena el reparto.
  if (vencieron.length)
    await desconectarSinRespuesta(
      env,
      db,
      vencieron.map((v) => v.conductor_id),
    ).catch((e: unknown) => console.error('sin respuesta: desconectar', String(e)));
  // C-REPARTO-SIN-ESPERAS: un viaje que falla no corta la vuelta de los demás.
  let fallidos = 0;
  const cadaUno = async (que: string, id: string, hacerlo: () => Promise<void>) => {
    try {
      await hacerlo();
    } catch (e) {
      fallidos++;
      console.error(`operaciones: ${que}, el viaje falló`, id, e);
      return e ?? new Error(que);
    }
    return null;
  };
  // C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard): la falta de ubicación NUNCA quita un viaje
  // aceptado (antes, a los 5 minutos, volvía a «buscando»). Solo cambia de conductor si él lo suelta o
  // si el pasajero cancela o pide otro. A los 3 minutos sin ubicación, UN aviso informativo al
  // conductor («¿Sigues en camino?»); el pasajero ve «señal débil» desde los 2 (viajesPasajero.ts).
  if (env)
    for (const s of await viajesPorAvisarSiguesEnCamino(db))
      await cadaUno('aviso «¿sigues en camino?»', s.operacion_id, async () => {
        await avisarSiguesEnCamino(env, db, {
          operacionId: s.operacion_id,
          conductorId: s.conductor_id,
          servicioId: s.servicio_id,
          zonaId: s.zona_id,
        });
      });
  // M2: un viaje que lleva demasiado buscando (desde que empezó a buscar, también tras una
  // liberación) se cierra como «sin conductor» y el pasajero lo ve en vez de esperar para siempre.
  // C-VIAJE-PROGRAMADO: un viaje reservado empieza a buscar unos minutos antes de su hora; se
  // cierra «sin conductor» recién a la hora (no antes) y al pasajero se le avisa, sin cargo.
  const { results: vencidos } = await db
    .prepare(
      `SELECT o.id, o.cliente_id, v.programado_para FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.estado_general = 'buscando' AND v.estado = 'buscando'
          AND COALESCE((SELECT MAX(e.creado_en) FROM eventos_operacion e
                         WHERE e.operacion_id = o.id AND e.estado_nuevo = 'buscando'), o.creado_en)
              < datetime('now', ?)
          AND (v.programado_para IS NULL OR v.programado_para <= datetime('now'))
          -- C-REPARTO-SIN-ESPERAS: con una oferta viva no se cierra debajo del conductor que la está
          -- mirando; al vencer (segundos), la vuelta siguiente lo cierra antes de ofrecerlo otra vez.
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id
                            AND f.estado = 'ofrecida' AND f.expira_en > datetime('now'))
        LIMIT 50`,
    )
    .bind(`-${MINUTOS_SIN_CONDUCTOR} minutes`)
    .all<{ id: string; cliente_id: string; programado_para: string | null }>();
  for (const v of vencidos)
    await cadaUno('cierre sin conductor', v.id, async () => {
      if (
        await cambiarEstadoViaje(db, {
          operacionId: v.id,
          desde: 'buscando',
          hacia: 'sin_conductor',
          actor: 'sistema',
          actorId: null,
          clave: `sin-conductor:${v.id}`,
          motivo: 'sin_conductor',
        })
      ) {
        // C-CUPON-DIVOOX: el regalo apartado vuelve al presupuesto del cupón.
        await liberarRegalo(db, v.id, 'sin_conductor');
        // C-SALDO-CLIENTE: el Saldo Divoox apartado vuelve entero al pasajero.
        await liberarSaldoViaje(db, v.id, 'sin_conductor');
        // C-VIAJE-TARJETA: sin conductor, la autorización de la tarjeta se anula entera.
        await (env ? soltarCobroViaje(env, db, v.id, 0) : Promise.resolve(0)).catch((e: unknown) =>
          console.error('viajes: anular cobro sin conductor', v.id, e),
        );
        if (env && v.programado_para)
          await avisarProgramadoSinConductor(env, db, v.id, v.cliente_id);
        // C-AVISOS-VIAJE: el viaje inmediato también avisa (el programado ya tiene el suyo).
        else await avisarPasoViaje(env, db, v.id, 'sin_conductor');
      }
    });
  // C-VIAJE-TARJETA: un pago que nunca se autorizó (la persona cerró la hoja de pago) no deja el
  // viaje colgado: a los 20 minutos se cancela y se anula el intento.
  const { results: sinPagar } = await db
    .prepare(
      `SELECT o.id FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE v.estado = 'pago_pendiente' AND o.creado_en < datetime('now', '-20 minutes') LIMIT 50`,
    )
    .all<{ id: string }>();
  for (const v of sinPagar)
    await cadaUno('cierre sin pago', v.id, async () => {
      if (
        await cambiarEstadoViaje(db, {
          operacionId: v.id,
          desde: 'pago_pendiente',
          hacia: 'cancelado',
          actor: 'sistema',
          actorId: null,
          clave: `sin-pago:${v.id}`,
          motivo: 'sin_pago',
          // C-AVISOS-VIAJE: sin aviso — el pago nunca se autorizó (la persona cerró la hoja de pago);
          // no hubo viaje que contar.
        })
      )
        await (env ? soltarCobroViaje(env, db, v.id, 0) : Promise.resolve(0)).catch((e: unknown) =>
          console.error('viajes: anular cobro sin pago', v.id, e),
        );
    });
  // C-TURNO-REPARTO: solo los que le tocan a esta vuelta, en su orden.
  const tocan = await viajesDeLaVuelta(db, turno);
  const { results: buscando } = await db
    .prepare(
      `SELECT o.id, o.servicio_id, o.zona_id, o.cliente_id, v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng, q.total, q.moneda, z.pais,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio, ${SQL_PUNTOS_ESPERA_MONTO} AS puntos_monto, v.metodo_pago, (SELECT p.tamano FROM envios_persona p WHERE p.operacion_id = o.id) AS tamano,
              v.conductor_preferido_id, v.programado_para, v.menor_nombre,
              (SELECT d.avisado_en IS NULL FROM viajes_directos d WHERE d.operacion_id = o.id) AS directo,
              EXISTS (SELECT 1 FROM fundador_viajes fv WHERE fv.operacion_id = o.id AND fv.estado = 'apartado') AS invitada,
              -- C-RADIO-OFERTA-PRECIO: el largo del viaje (de él sale su precio) y cuánto lleva buscando
              -- (desde que empezó a buscar, también tras una liberación: la MISMA cuenta que «sin conductor»).
              q.distancia_m,
              (julianday('now') - julianday(COALESCE((SELECT MAX(e.creado_en) FROM eventos_operacion e
                 WHERE e.operacion_id = o.id AND e.estado_nuevo = 'buscando'), o.creado_en))) * 1440 AS minutos_buscando
         FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN zonas z ON z.id = o.zona_id
        WHERE o.id IN (SELECT value FROM json_each(?1)) AND o.estado_general = 'buscando'
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id AND f.estado = 'ofrecida')`,
    )
    .bind(JSON.stringify(tocan))
    .all<{
      id: string;
      servicio_id: string;
      zona_id: string;
      cliente_id: string;
      origen_lat: number;
      origen_lng: number;
      destino_lat: number | null;
      destino_lng: number | null;
      total: number | null;
      tarifa_servicio: number;
      puntos_monto: number;
      moneda: string | null;
      pais: string | null;
      metodo_pago: string | null;
      tamano: TamanoPaquete | null;
      conductor_preferido_id: string | null;
      programado_para: string | null;
      menor_nombre: string | null;
      directo: number | null;
      invitada: number;
      distancia_m: number | null;
      minutos_buscando: number | null;
    }>();
  buscando.sort((a, b) => tocan.indexOf(a.id) - tocan.indexOf(b.id));
  let ofrecidas = 0;
  // C-ACTUALIZAR-COMO-LOS-GRANDES: solo por debajo de la mínima CRÍTICA no le llega ningún viaje nuevo.
  const appVieja = await conductoresConAppVieja(db, env ?? {});
  const yaOfrecidos = new Set<string>();
  // C-MODERACION: un viaje nunca se le ofrece a un conductor que el pasajero bloqueó (ni a uno que
  // bloqueó al pasajero). Una consulta por vuelta.
  const bloqueadas = buscando.length
    ? await parejasBloqueadas(
        db,
        buscando.map((o) => o.cliente_id),
      )
    : new Map<string, Set<string>>();
  // C-MODO-DESTINO (BRE-R2): el modo destino vale para todos los servicios, no solo comida: quien
  // lo tiene encendido solo recibe viajes y envíos cuyo destino lo acerca al suyo.
  // C-REGRESO-PASAJERO: en la MISMA consulta, los regresos vigentes con los números de su país.
  const destinos = buscando.length
    ? await destinosActivos(db, true)
    : new Map<string, DestinoActivo>();
  // C-OFERTA-SEGUNDOS-PANEL: los segundos para aceptar salen de Configuración, leídos en memoria (una
  // lectura por minuto y servidor, nunca una por oferta).
  const segundosPanel = buscando.length ? await leerSegundosOferta(db) : undefined;
  // C-RADIO-OFERTA-PRECIO: la regla del radio, de Configuración (en memoria, una lectura por minuto).
  const radioPanel = buscando.length ? await leerRadioOferta(db) : RADIO_OFERTA_FABRICA;
  // C-DESPACHO-VISITANTE: la versión de la app y el modo destino de los conductores de visita, leídos en
  // la base donde viven (una vez por base y por vuelta, solo si hay alguno).
  const deOtraBase = new Map<
    D1Database,
    Promise<{ viejas: Set<string>; destinos: Map<string, DestinoActivo> }>
  >();
  const repartirUno = async (op: (typeof buscando)[number]): Promise<void> => {
    // C-RADIO-OFERTA-PRECIO (17 dic 2026, todos los países): hasta dónde se ofrece este viaje ahora.
    // Un viaje corto y barato no va lejos; uno largo empieza cerca y el radio crece por minuto.
    const radio = radioDeLaOferta(radioPanel, {
      servicio: op.servicio_id,
      pais: op.pais,
      kmViaje: op.distancia_m == null ? null : Number(op.distancia_m) / 1000,
      minutosBuscando: Number(op.minutos_buscando ?? 0),
    });
    // C-PROMO-CONDUCTOR-FUNDADOR: una carrera invitada nunca va al conductor de confianza si él no
    // está apuntado (o ya llegó a su tope del día): pasa directo al reparto entre apuntados.
    const confianzaInvitada =
      !op.invitada ||
      !op.conductor_preferido_id ||
      (await conductoresParaInvitada(db, [op.conductor_preferido_id], op.zona_id)).has(
        op.conductor_preferido_id,
      );
    // C-CONDUCTOR-CONFIANZA: primero, y solo a él, el conductor de confianza del cliente.
    const confianza =
      op.conductor_preferido_id && confianzaInvitada && !appVieja.has(op.conductor_preferido_id)
        ? await turnoDeConfianza(env, db, op, bloqueadas, yaOfrecidos, hacer)
        : 'libre';
    if (confianza === 'ofrecida') {
      ofrecidas++;
      return;
    }
    if (confianza === 'esperar') return;
    const { candidatos, fuente, fueraDelRadio } = await candidatosParaOperacion(
      env,
      db,
      {
        id: op.id,
        clienteId: op.cliente_id,
        servicioId: op.servicio_id,
        zonaId: op.zona_id,
        lat: op.origen_lat,
        lng: op.origen_lng,
        radioKm: radio.radioKm,
        minutosBuscando: Number(op.minutos_buscando ?? 0),
      },
      hacer,
    );
    // M3 (C-OFERTA-COMPLETA): el conductor ve cuánto gana antes de aceptar, como en Uber: el
    // precio fijo del viaje menos la comisión de la política de Divoox que rija (si rige).
    const comisionEntera =
      op.total != null && op.moneda && op.pais
        ? ((
            await comisionConductor(db, {
              servicio: SERVICIO_FINANCIERO.get(op.servicio_id) ?? 'ride',
              pais: op.pais,
              ciudad: op.zona_id,
              moneda: op.moneda,
              // C-QUIEN-PAGA-VIAJES: la comisión, sobre el precio del viaje (sin la tarifa de
              // servicio). Lo que gana = lo que paga el pasajero menos la comisión entera.
              valor: op.total - Number(op.tarifa_servicio ?? 0),
            }).catch((e: unknown) => {
              console.error('operaciones: comisión de la oferta', e);
              return null;
            })
          )?.monto ?? 0)
        : 0;
    // C-ESPERA-PUNTOS: lo que pagaron los puntos sale de la comisión de Divoox; lo que gana el
    // conductor (lo que cobra en mano menos lo que entrega) sigue siendo su precio entero.
    const comision = Math.max(0, comisionEntera - Number(op.puntos_monto ?? 0));
    const ganancia = op.total != null ? op.total - comision : 0;
    // C-SALDO-OFERTAS (13 nov 2026): donde rige el prepago, no se le ofrece el viaje a quien no le
    // alcanza el saldo para la comisión (igual no podría aceptarlo); en su app ve por qué.
    // C-DESPACHO-VISITANTE: el saldo de un conductor de visita está en SU base (nunca se copia aquí).
    const { pais, moneda, zona_id: zonaOp, metodo_pago: metodoPago } = op;
    const destinoViaje =
      op.destino_lat != null && op.destino_lng != null
        ? { lat: Number(op.destino_lat), lng: Number(op.destino_lng) }
        : null;
    const recogida = { lat: Number(op.origen_lat), lng: Number(op.origen_lng) };
    // C-REGRESO-PASAJERO: ¿este viaje lo lleva de regreso a su ciudad base? (rumbo y acercamiento).
    const vaDeRegreso = (c: { conductorId: string; lat: number; lng: number }) => {
      const d = destinos.get(c.conductorId);
      return (
        d?.tipo === 'regreso' &&
        destinoViaje != null &&
        rumboHaciaCasa(c, recogida, destinoViaje, d, d.ajustes)
      );
    };
    // C-SIN-OFERTA-MOTIVO: cada descartado se cuenta con la PRIMERA razón por la que quedó fuera.
    const cuentaDescartes = new Map<string, number>();
    const descartar = (razon: string) => {
      cuentaDescartes.set(razon, (cuentaDescartes.get(razon) ?? 0) + 1);
      return false;
    };
    // C-REPARTO-SIN-ESPERAS: los filtros se miran por tandas, en el orden del reparto. Cada consulta
    // lleva un parámetro por conductor y la base admite cien: con la lista entera, una ciudad con
    // muchos conductores libres dejaría el viaje sin repartir. Y con alguien que puede recibirlo en la
    // primera tanda, no se lee nada de los demás.
    const aptosDe = async (grupo: Candidato[]): Promise<Candidato[]> => {
      const sinSaldo =
        comision > 0 && pais && moneda
          ? await enSuBase(
              db,
              grupo,
              (b, cs) =>
                sinSaldoPara(
                  b,
                  cs.map((c) => c.conductorId),
                  pais,
                  moneda,
                  comision,
                ),
              unirConjuntos,
            )
          : new Set<string>();
      // C-PROMO-CONDUCTOR-FUNDADOR: la carrera invitada SOLO va a conductores apuntados y por debajo de
      // su tope del día (la oferta llega sin marca). A los demás nunca les llega.
      const paraInvitada = op.invitada
        ? await enSuBase(
            db,
            grupo,
            (b, cs) =>
              conductoresParaInvitada(
                b,
                cs.map((c) => c.conductorId),
                zonaOp,
              ),
            unirMapas,
          )
        : null;
      // C-PAGO-MOVIL-VIAJE: un viaje con pago móvil va a quien tiene su pago móvil cargado.
      const conPagoMovil =
        esPagoACelular(metodoPago) && pais
          ? await enSuBase(
              db,
              grupo,
              (b, cs) =>
                conductoresConPagoMovil(
                  b,
                  cs.map((c) => c.conductorId),
                  pais,
                  metodoPago ?? undefined,
                ),
              unirConjuntos,
            )
          : null;
      // C-ENVIO-TAMANO: un paquete mediano o grande solo va a quien lo puede llevar en su vehículo.
      const vehiculos =
        op.tamano === 'mediano' || op.tamano === 'grande'
          ? await enSuBase(
              db,
              grupo,
              (b, cs) =>
                vehiculosActivos(
                  b,
                  cs.map((c) => c.conductorId),
                ),
              unirMapas,
            )
          : null;
      // C-VIAJES-FIJOS: el viaje de un menor solo va a un vehículo que acepta menores.
      const conMenores = op.menor_nombre
        ? await enSuBase(
            db,
            grupo,
            (b, cs) =>
              vehiculosConMenores(
                b,
                cs.map((c) => c.vehiculoId),
              ),
            unirConjuntos,
          )
        : null;
      for (const c of grupo) {
        if (!c.visitante) continue;
        const b = c.visitante.db;
        if (!deOtraBase.has(b))
          deOtraBase.set(
            b,
            Promise.all([conductoresConAppVieja(b, env ?? {}), destinosActivos(b, true)])
              .then(([viejas, destinos]) => ({ viejas, destinos }))
              .catch((e: unknown) => {
                console.error('operaciones: app y destino de los conductores de visita', e);
                return { viejas: new Set<string>(), destinos: new Map<string, DestinoActivo>() };
              }),
          );
        const deSuBase = await deOtraBase.get(b)!;
        if (deSuBase.viejas.has(c.conductorId)) appVieja.add(c.conductorId);
        const suDestino = deSuBase.destinos.get(c.conductorId);
        if (suDestino) destinos.set(c.conductorId, suDestino);
      }
      const aptos = grupo.filter((c) => {
        if (yaOfrecidos.has(c.conductorId)) return descartar('ya_ofrecido');
        if (appVieja.has(c.conductorId)) return descartar('app_vieja');
        if (conMenores && !conMenores.has(c.vehiculoId)) return descartar('vehiculo');
        if (bloqueadas.get(op.cliente_id)?.has(c.conductorId)) return descartar('bloqueado');
        if (vehiculos && op.tamano) {
          const v = vehiculos.get(c.conductorId);
          if (!v || !vehiculoLlevaPaquete(op.tamano, v)) return descartar('vehiculo');
        }
        if (sinSaldo.has(c.conductorId)) return descartar('sin_saldo');
        if (paraInvitada && !paraInvitada.has(c.conductorId)) return descartar('no_apuntado');
        if (conPagoMovil && !conPagoMovil.has(c.conductorId)) return descartar('sin_pago_movil');
        const destino = destinos.get(c.conductorId);
        if (!destino) return true;
        // C-REGRESO-PASAJERO: con el regreso encendido, solo viajes que lo llevan hacia su ciudad.
        const va =
          destino.tipo === 'regreso'
            ? vaDeRegreso(c)
            : destinoViaje != null && acercaAlDestino(c, destinoViaje, destino);
        return va || descartar('modo_destino');
      });
      // C-PROMO-CONDUCTOR-FUNDADOR: entre los apuntados cercanos va primero al que le faltan menos
      // invitadas para completar las suyas (así cierran y nadie queda a medias); a igual cuenta, el
      // orden de siempre (el orden de `sort` es estable).
      if (paraInvitada)
        aptos.sort(
          (a, b) => (paraInvitada.get(b.conductorId) ?? 0) - (paraInvitada.get(a.conductorId) ?? 0),
        );
      return aptos;
    };
    // C-OFERTA-SEGUNDOS-PANEL: lo que dura la oferta sale de su servicio y su país (tiempoOferta.ts).
    const segundos = segundosOfertaOperacion(op.servicio_id, op.pais, segundosPanel);
    // C-REPARTO-SIN-QUIEN-PIDE (28 dic 2026): si la base no guarda la oferta (un disparador la frena, el
    // conductor acaba de tomar otra cosa…), la vuelta NO se pierde: se prueba con el siguiente y queda
    // contado. Antes el viaje esperaba un minuto más, en silencio, y en cada vuelta se repetía igual.
    const tandas = enTandas(candidatos);
    // A quien ya no se le pudo guardar la oferta de este viaje le toca al final: si no, cada vuelta
    // probaba con los mismos cinco y nunca llegaba al sexto.
    const yaFallaron = sinOfertaGuardada(db, op.id);
    let reserva: Candidato[] = [];
    const masAptos = async (): Promise<Candidato[]> => {
      for (let grupo = tandas.shift(); grupo; grupo = tandas.shift()) {
        const aptos = await aptosDe(grupo);
        const nuevos = aptos.filter((c) => !yaFallaron.has(c.conductorId));
        if (nuevos.length) return nuevos;
        reserva = reserva.concat(aptos);
      }
      const ultimos = reserva;
      reserva = [];
      return ultimos;
    };
    let restantes = await masAptos();
    const noCreada = async (c: Candidato) => {
      descartar('oferta_no_creada');
      yaFallaron.add(c.conductorId);
      restantes = restantes.filter((x) => x !== c);
      if (!restantes.length) restantes = await masAptos();
    };
    let hecha: { elegido: Candidato; intentos: number; gananciaElegido: number } | null = null;
    let cerrado = false;
    for (let prueba = 0; prueba < PRUEBAS_POR_VUELTA && !hecha && !cerrado; prueba++) {
      // C-REGRESO-PASAJERO: el que va de regreso pasa adelante si su recogida está a no más de la del
      // más cercano + 3 km (los números de su país); si no, manda el orden de siempre.
      const c = elegirConRegreso(
        restantes,
        vaDeRegreso,
        (x) => destinos.get(x.conductorId)?.ajustes.extraRecogidaKm ?? 0,
      );
      if (!c) break;
      // C-FLOTA-REGIMEN: al conductor de una flota la oferta le muestra lo que gana con su 15 %.
      const flota =
        comisionEntera > 0 && op.total != null
          ? await comisionFlota(
              c.visitante?.db ?? db,
              c.conductorId,
              op.total - Number(op.tarifa_servicio ?? 0),
            ).catch(() => null)
          : null;
      const gananciaElegido =
        flota == null || op.total == null
          ? ganancia
          : op.total - Math.max(0, flota - Number(op.puntos_monto ?? 0));
      // C-DESPACHO-VISITANTE: la oferta nombra al conductor de visita y a su vehículo; aquí van como
      // reflejo (sin clave y sin dinero). Si no se pudo, pasa al siguiente.
      if (c.visitante)
        try {
          await reflejarConductor(db, c.visitante.db, c.conductorId, c.vehiculoId);
        } catch (e) {
          console.error('operaciones: reflejo del conductor de visita', c.conductorId, e);
          await noCreada(c);
          continue;
        }
      // C-REPARTO-SIN-ESPERAS: la oferta que vuelve al mismo conductor pisa la anterior (misma fila). Antes
      // de pisarla, lo que pasó con ella queda en el rastro del viaje: cuándo salió, cuándo venció y si
      // la app la llegó a mostrar. Solo escribe si había una vencida; una vez por intento.
      await db
        .prepare(OFERTA_ANTERIOR_SQL)
        .bind(op.id, c.conductorId)
        .run()
        .catch((e: unknown) => console.error('operaciones: guardar la oferta anterior', op.id, e));
      // La condición repite la regla de «libre» en la MISMA sentencia: si entre la consulta y aquí
      // el conductor tomó otra cosa, la oferta no se crea. Y un viaje tiene UNA oferta abierta: si otra
      // vuelta a la vez ya lo ofreció, tampoco (sin esto, probar con el siguiente lo ofrecería a dos).
      const r = await db
        .prepare(
          `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, ganancia_centavos, km, fuente)
           SELECT ?1, ?2, ?3, 'ofrecida', datetime('now', ?4), ?5, ?6, ?7
            WHERE NOT EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?2)
              AND NOT EXISTS (SELECT 1 FROM ofertas_operacion WHERE conductor_id = ?2 AND estado = 'ofrecida')
              AND NOT EXISTS (SELECT 1 FROM ofertas_operacion WHERE operacion_id = ?1 AND estado = 'ofrecida')
              AND EXISTS (SELECT 1 FROM operaciones WHERE id = ?1 AND estado_general = 'buscando')
           -- C-REOFERTA-VENCIDA: la oferta que dejó vencer vuelve como NUEVA (cuenta atrás desde ahora).
           ON CONFLICT(operacion_id, conductor_id) DO UPDATE SET
             estado = 'ofrecida', vehiculo_id = excluded.vehiculo_id, expira_en = excluded.expira_en,
             ganancia_centavos = excluded.ganancia_centavos, km = excluded.km,
             creada_en = datetime('now'), respondida_en = NULL,
             -- C-OFERTAS-GUAYANA: la vuelta es otra oferta: su fuente, su aviso y su «vista» de cero.
             fuente = excluded.fuente, aviso_estado = NULL, vista_en = NULL,
             intentos = ofertas_operacion.intentos + 1
           WHERE ofertas_operacion.estado = 'vencida'
             AND ofertas_operacion.expira_en <= datetime('now', '-${SEGUNDOS_RESPIRO_REOFERTA} seconds')
             AND ofertas_operacion.intentos < ${OFERTAS_POR_CONDUCTOR}
           RETURNING intentos`,
        )
        .bind(
          op.id,
          c.conductorId,
          c.vehiculoId,
          `+${segundos} seconds`,
          Math.max(0, gananciaElegido),
          // C-TIEMPOS-OPERACION: km a la recogida, en el mismo INSERT (la llegada prevista del conductor).
          Number.isFinite(c.km) ? c.km : null,
          c.fuente ?? fuente,
        )
        .all<{ intentos: number }>();
      const intentos = r.results[0]?.intentos;
      if (intentos != null) hecha = { elegido: c, intentos, gananciaElegido };
      else {
        // Si ya no busca, o ya lo tiene ofrecido otra vuelta, no hay nada que probar ni que anotar (y
        // este conductor no falló: no se le manda al final de la fila).
        cerrado = !(await sigueSinOferta(db, op.id));
        if (!cerrado) {
          console.warn('operaciones: la oferta no se creó, se prueba con el siguiente', op.id);
          await noCreada(c);
        }
      }
    }
    if (cerrado) return;
    // C-SIN-OFERTA-MOTIVO (18 dic 2026): si nadie recibe la oferta en esta vuelta, queda escrito por qué.
    if (!hecha)
      await guardarMotivoSinOferta(db, op.id, {
        candidatos: candidatos.length,
        fueraDelRadio,
        descartes: Object.fromEntries(cuentaDescartes),
        radioKm: radio.radioKm,
        topeKm: radio.topeKm,
        cerca: {
          servicioId: op.servicio_id,
          zonaId: op.zona_id,
          lat: Number(op.origen_lat),
          lng: Number(op.origen_lng),
          clienteId: op.cliente_id,
        },
        minutos: Number(op.minutos_buscando ?? 0),
        ubicacionMin: minutosUbicacionBuscando(op.minutos_buscando ?? 0),
      });
    // C-PROMO-CONDUCTOR-FUNDADOR: una carrera invitada nunca se le ofrece ni se le pide a un
    // conductor no apuntado; si ninguno la toma, el viaje se cierra sin conductor y la invitación
    // vuelve al cliente (no la pierde).
    if (!hecha && op.invitada) return;
    if (!hecha) {
      // Quedan conductores por probar: les toca en la vuelta siguiente, no hace falta llamar a nadie más.
      if (restantes.length) return;
      // C-SIN-CONDUCTORES-CERCA: nadie a quien ofrecerlo: Camila llama a los desconectados más
      // cercanos, de 5 en 5 (una tanda más cada 60 segundos mientras el viaje siga buscando).
      const { llamarConductoresCerca } = await import('./sinConductoresCerca');
      await llamarConductoresCerca(env, db, {
        id: op.id,
        clienteId: op.cliente_id,
        servicioId: op.servicio_id,
        zonaId: op.zona_id,
        lat: Number(op.origen_lat),
        lng: Number(op.origen_lng),
        pais: op.pais,
        moneda: op.moneda,
        comision,
        // C-RADIO-OFERTA-PRECIO: Camila tampoco llama a nadie más lejos que el tope de este viaje.
        kmTope: radio.topeKm,
      }).catch((e: unknown) => console.error('operaciones: llamado cliente cerca', op.id, e));
      return;
    }
    const { elegido, intentos, gananciaElegido } = hecha;
    yaOfrecidos.add(elegido.conductorId);
    ofrecidas++;
    if (env)
      await avisarTiempoReal(
        env,
        op.zona_id,
        [
          {
            id: `oferta-op:${op.id}:${elegido.conductorId}`,
            para: { usuarios: [elegido.conductorId] },
            datos: { tipo: 'oferta_operacion', operacionId: op.id, km: elegido.km, fuente },
          },
        ],
        hacer,
      );
    // C-OFERTA-AVISO (18 nov 2026, todos los países): la oferta también llega al celular, como la
    // de comida (y como DoorDash y Uber): con la app en segundo plano el sondeo no corre y el tiempo
    // real puede no estar. Sin esto el conductor no se enteraba y la oferta vencía en silencio.
    // C-REOFERTA-TOPE: al celular, solo la primera oferta y la primera vuelta.
    if (env && Number(intentos) <= AVISOS_POR_CONDUCTOR)
      await avisarOferta(env, db, {
        operacionId: op.id,
        conductorId: elegido.conductorId,
        // C-DESPACHO-VISITANTE: sus teléfonos están en la base donde vive.
        baseCelular: elegido.visitante?.db,
        intentos: Number(intentos),
        aviso: (i) =>
          avisoOfertaOperacion(
            i,
            op.servicio_id,
            Math.max(0, gananciaElegido),
            op.moneda ?? 'USD',
            elegido.km,
            op.id,
            segundos,
          ),
      });
  };
  // C-REPARTO-SIN-ESPERAS: un viaje que falla no deja sin su turno a los que vienen detrás. Queda en el
  // registro y en el rastro del viaje, y el reloj lo cuenta como fallo (rutas/operacion.ts).
  for (const op of buscando) {
    const fallo = await cadaUno('reparto', op.id, () => repartirUno(op));
    if (fallo) await anotarFalloDelReparto(db, op.id, fallo);
  }
  return { ofrecidas, fallidos };
}

/**
 * C-REPARTO-SIN-ESPERAS: la oferta vencida de este conductor para este viaje, copiada al rastro antes de
 * que la siguiente la pise. Sin esto, del primer intento no quedaba ni la hora.
 */
export const OFERTA_ANTERIOR_SQL = `INSERT OR IGNORE INTO eventos_operacion
    (operacion_id, tipo, actor_id, actor_rol, datos_json, idempotencia)
  SELECT f.operacion_id, 'oferta_anterior', f.conductor_id, 'sistema',
         json_object('intento', f.intentos, 'creadaEn', f.creada_en, 'vencioEn', f.expira_en, 'km', f.km,
                     'fuente', f.fuente, 'aviso', f.aviso_estado, 'vistaEn', f.vista_en),
         'oferta-anterior:' || f.operacion_id || ':' || f.conductor_id || ':' || f.intentos
    FROM ofertas_operacion f
   WHERE f.operacion_id = ?1 AND f.conductor_id = ?2 AND f.estado = 'vencida'`;

/** Cuánto falta para que venza la próxima oferta viva (por el índice de las ofertas abiertas). */
export const OFERTA_POR_VENCER_SQL = `SELECT MIN(unixepoch(f.expira_en)) - unixepoch('now') AS faltan
  FROM ofertas_operacion f JOIN operaciones o ON o.id = f.operacion_id
 WHERE f.estado = 'ofrecida' AND o.estado_general = 'buscando'`;

/** Hasta cuándo sigue el reloj después de su vuelta (Cloudflare corta a los 30 s de contestar). */
const MS_AL_VENCER = 28_000;
const esperarMs = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/**
 * C-REPARTO-SIN-ESPERAS (28 dic 2026): la oferta que vence dentro de este minuto pasa al siguiente al
 * vencer, sin esperar la vuelta del minuto próximo, aunque nadie tenga la app abierta. Lee una vez; si no
 * hay ninguna por vencer, termina ahí. Las que vencen más allá del margen quedan para la vuelta siguiente.
 */
export async function repartirAlVencer(
  env: Env,
  db: D1Database,
  hasta: number,
  dormir: (ms: number) => Promise<void> = esperarMs,
  ahora: () => number = Date.now,
): Promise<number> {
  let vueltas = 0;
  for (let i = 0; i < 8; i++) {
    const f = await db.prepare(OFERTA_POR_VENCER_SQL).first<{ faltan: number | null }>();
    if (f?.faltan == null) break;
    const ms = Number(f.faltan) * 1000;
    if (ahora() + Math.max(0, ms) > hasta) break;
    if (ms > 0) await dormir(ms);
    else {
      vueltas++;
      await repartirOperaciones(env, db);
    }
  }
  return vueltas;
}

/**
 * La tarea «operaciones» del reloj. Un viaje que falla ya no corta la vuelta de los demás, pero la tarea
 * sigue quedando en rojo para la salud: el fallo no se esconde.
 */
export async function repartirConElReloj(env: Env, db: D1Database) {
  const hasta = Date.now() + MS_AL_VENCER;
  const r = await repartirSinEsconderFallos(env, db);
  env.ESPERAR_DESPUES?.(
    repartirAlVencer(env, db, hasta).catch((e: unknown) =>
      console.error('operaciones: pasada al vencer', e),
    ),
  );
  return r;
}

/** Para las tareas del reloj: reparte y, si algún viaje falló, lo dice con un error (los demás ya siguieron). */
export async function repartirSinEsconderFallos(env: Env | undefined, db: D1Database) {
  const r = await repartirOperaciones(env, db);
  if (r.fallidos)
    throw new Error(`El reparto falló en ${r.fallidos} viaje(s); los demás siguieron.`);
  return r;
}

/**
 * C-OFERTA-ENTREGA (15 dic 2026, Guayana: «no repicaban» y no había cómo saberlo) — todos los países.
 * Manda el aviso de la oferta al celular y deja escrito en la oferta si salió ('enviado'), si el
 * conductor no tiene teléfono registrado ('sin_telefono') o si Expo no lo tomó ('no_enviado'). El
 * ticket de cada teléfono va a avisos_recibos (aviso «oferta:<viaje>:<conductor>:<vuelta>») y el reloj
 * pide su recibo de entrega como el de los avisos masivos (C-RECIBOS-AVISOS). Nunca lanza: la oferta
 * ya está hecha y no se deshace por un aviso.
 */
async function avisarOferta(
  env: Env,
  db: D1Database,
  a: {
    operacionId: string;
    conductorId: string;
    /** La base donde están sus teléfonos, si no es la del viaje (C-DESPACHO-VISITANTE). */
    baseCelular?: D1Database;
    intentos: number;
    /** El aviso en el idioma de cada teléfono (C-AVISOS-IDIOMA). */
    aviso: (idioma: string) => ReturnType<typeof avisoOfertaOperacion>;
  },
) {
  try {
    const r = await notificar(
      env,
      a.baseCelular ?? db,
      { id: a.conductorId, app: 'repartidor' },
      (i) => a.aviso(i),
    );
    const estado =
      r.tickets.length || r.enviados ? 'enviado' : r.telefonos ? 'no_enviado' : 'sin_telefono';
    await db
      .prepare(
        "UPDATE ofertas_operacion SET aviso_estado = ? WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'",
      )
      .bind(estado, a.operacionId, a.conductorId)
      .run();
    await guardarTickets(
      db,
      `oferta:${a.operacionId}:${a.conductorId}:${a.intentos}`,
      r.tickets.map((t) => ({ ...t, usuarioId: a.conductorId })),
    );
  } catch (x) {
    console.error('operaciones: aviso de la oferta', x);
  }
}

/** Los disparadores que sostienen la exclusividad (esquemaFase3.ts). Si falta uno, la salud lo dice. */
export const DISPARADORES_EXCLUSIVIDAD = [
  'pedidos_ocupa_conductor',
  'pedidos_libera_por_estado',
  'pedidos_libera_al_soltar',
  'pedidos_reactiva_ocupa',
  'pedidos_reasigna_ocupa',
  'pedidos_ocupa_al_crear',
  'pedidos_libera_al_borrar',
  'operaciones_ocupa_conductor',
  'operaciones_al_asignar',
  'operaciones_libera_conductor',
  'operaciones_libera_al_terminar',
  'operaciones_estado_coherente',
  'operaciones_conductor_coherente',
  'viajes_transicion_valida',
  'viajes_actor_solo_con_transicion',
  'viajes_al_cambiar_estado',
  'repartidores_vehiculo_fijo_en_operacion',
] as const;

/**
 * C-FLEX-EXCLUSIVO (16 nov 2026): los disparadores del bloque de Flex (esquemaFlex.ts). Aparte de
 * los de la Fase 3 porque su vuelta atrás (docs/fase-3/revertir.sql) no los toca; la salud de la
 * exclusividad exige los dos grupos.
 */
export const DISPARADORES_BLOQUE_FLEX = [
  'rutas_flex_conductor_libre',
  'rutas_flex_ocupa_conductor',
  'rutas_flex_libera_conductor',
  'rutas_flex_conductor_fijo',
  'rutas_flex_desconecta_conductor',
  'repartidores_no_conecta_en_bloque_flex',
] as const;

/** Pieza «exclusividad» de la salud: todos los disparadores puestos y cero inconsistencias. */
export async function saludExclusividad(
  db: D1Database,
  /** C-LECTURAS-SALUD: los disparadores ya leídos por el canario (una sola lectura de sqlite_master). */
  presentes?: Set<string>,
): Promise<'ok' | 'error'> {
  const todos = [...DISPARADORES_EXCLUSIVIDAD, ...DISPARADORES_BLOQUE_FLEX];
  const hay = presentes
    ? cuantosHay(presentes, todos)
    : await db
        .prepare(
          `SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger' AND name IN (${todos.map(() => '?').join(',')})`,
        )
        .bind(...todos)
        .first<{ n: number }>()
        .then((d) => Number(d?.n));
  if (hay !== todos.length) return 'error';
  // C-FLEX-EXCLUSIVO: además, nadie conectado mientras hace un bloque de Flex (las vistas ya
  // existen en producción y «CREATE VIEW IF NOT EXISTS» no las cambia: va en la misma consulta).
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM inconsistencias_operaciones)
            + (SELECT COUNT(*) FROM conductor_ocupacion c
                 JOIN repartidores d ON d.usuario_id = c.conductor_id
                WHERE c.ruta_id IS NOT NULL AND d.conectado = 1) AS n`,
    )
    .first<{ n: number }>();
  return Number(f?.n ?? 0) === 0 ? 'ok' : 'error';
}
