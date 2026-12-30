import { distanciaKm, radioDeLaOferta } from '@tumbite/compartido';
import { sqlUbicacionSirve } from './telefonoVivo';
import { sqlAptos } from './aprobadosNoElegibles';
import { avisarPorWhatsapp } from './avisosWhatsapp';
import { correoNoDePruebaSql } from './correosDePrueba';
import { zonaRealSql } from './cuentaPais';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { leerAjustesLlamado } from './llamadoConectarse';
import { leerRadioOferta } from './radioOferta';
import { notificar } from './notificaciones';
import { KM_MAXIMO_OFERTA, MINUTOS_UBICACION_VIGENTE, sinSaldoPara } from './operaciones';
import { esPlataformaDelInstaladorViejo } from './instaladorViejo';
import { esMenor } from './versionApp';
import { AVISO, plantillaAviso, textoAviso } from './whatsappPlantillasAvisos';

/**
 * C-SIN-CONDUCTORES-CERCA (6 dic 2026, emergencia ordenada por Gerencia: «ya estamos en vivo, no
 * podemos estar fallando») — todos los países. En la auditoría de producción, 19 de 22 viajes de Moto y
 * Carro los canceló el pasajero porque no había ningún conductor conectado cerca, y su pantalla solo
 * decía «Buscando conductor», sin más. Ahora:
 *
 * - El pasajero lo sabe ANTES de pedir (`disponibilidadCerca`, en la cotización): con el MISMO radio
 *   que el despacho (C-RADIO-OFERTA-PRECIO: el tope de ese viaje) y la MISMA frescura de ubicación (MINUTOS_UBICACION_VIGENTE) que el despacho. Si
 *   del otro servicio (Moto ↔ Carro) sí hay, se le sugiere. Y puede pedir «Avísame cuando haya uno»
 *   (`guardarAvisame` y `vueltaAvisame`): un aviso por la app, UNA vez, que caduca a las 2 horas.
 * - Si pide igual y a los 60 segundos nadie recibió la oferta (`sinOfertaTodavia`), la pantalla de
 *   búsqueda dice la verdad.
 * - Camila, del equipo Divoox, llama a los conductores DESCONECTADOS más cercanos a la recogida
 *   (`llamarConductoresCerca`, desde el despacho): aprobados (la MISMA vista del reparto, sin
 *   «conectado»), con saldo para la comisión (la MISMA regla del despacho), de esa ciudad (zona REAL) y
 *   de ese servicio. De 5 en 5; cada 60 segundos, los 5 siguientes, mientras el viaje siga buscando
 *   (aceptado, cancelado o sin conductor ya no entra al despacho). Por la app si tiene avisos de Driver;
 *   si no, por WhatsApp (pieza única `avisarPorWhatsapp`; sin plantilla aprobada queda su motivo). Como
 *   mucho una vez cada 30 minutos por conductor, con registro en `llamados_cliente_cerca`. Nunca a
 *   cuentas de prueba, de ejemplo, de revisión de las tiendas ni del equipo interno.
 * - Respeta el interruptor del llamado a conectarse (`llamado_conectarse`: encendido y ciudades
 *   apagadas) y la baja del conductor («Avisos de mucha demanda», `llamados_bajas`).
 */

export const POR_TANDA = 5;
export const SEGUNDOS_ENTRE_TANDAS = 60;
export const MINUTOS_TOPE_CONDUCTOR = 30;
export const HORAS_AVISAME = 2;
export const SEGUNDOS_SIN_OFERTA = 60;
/**
 * C-LLAMADO-SOLO-LOS-CERCANOS: a cuántos desconectados, los más cercanos a la recogida, se les mira si el
 * reparto los tomaría (cada uno cuesta decenas de lecturas). De ellos se llama a los `POR_TANDA` mejores.
 */
export const CERCANOS_POR_LLAMADO = 40;
/** C-INSTALADOR-VIEJO: el instalador directo de Driver sin número de tienda dice «0.1.0». */
const MINIMO_TIENDA = [0, 1, 1] as const;

const OTRO = new Map<string, 'moto' | 'carro'>([
  ['moto', 'carro'],
  ['carro', 'moto'],
]);

/**
 * ¿Hay al menos un conductor elegible de este servicio, conectado con ubicación reciente, a no más del
 * radio del despacho de la recogida? UNA lectura por índice, acotada a un cuadrado alrededor del punto.
 */
export async function hayConductorCerca(
  db: D1Database,
  p: {
    servicioId: string;
    zonaId: string;
    lat: number;
    lng: number;
    /**
     * C-RADIO-OFERTA-PRECIO: el tope del viaje que se cotiza (el mismo del despacho). Sin él, el techo
     * absoluto (el «Avísame» no tiene viaje).
     */
    kmTope?: number;
    /** C-REPARTO-SIN-ESPERAS: quien pregunta no cuenta como conductor cerca de sí mismo. */
    clienteId?: string | null;
  },
): Promise<boolean> {
  return (await conductoresConectadosCerca(db, p, 20)).length > 0;
}

/**
 * C-AGENTE-OFERTA: los conductores elegibles de ese servicio, conectados con ubicación reciente, a no
 * más del radio de la recogida (hasta `tope`). Es la misma lectura de `hayConductorCerca`, pero dice
 * CUÁNTOS y cuáles: con eso el agente calcula si la demanda es real frente a los conectados.
 */
export async function conductoresConectadosCerca(
  db: D1Database,
  p: {
    servicioId: string;
    zonaId: string;
    lat: number;
    lng: number;
    kmTope?: number;
    /** C-REPARTO-SIN-QUIEN-PIDE: quien pide el viaje no cuenta como conductor cerca. */
    clienteId?: string | null;
  },
  tope = 60,
): Promise<string[]> {
  const km = Math.min(p.kmTope ?? KM_MAXIMO_OFERTA, KM_MAXIMO_OFERTA);
  const dLat = km / 111;
  const dLng = km / (111 * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180)));
  const { results } = await db
    .prepare(
      `SELECT e.conductor_id, e.lat, e.lng FROM conductores_elegibles e
        WHERE e.servicio_id = ? AND e.zona_id = ? AND e.lat IS NOT NULL
          AND ${sqlUbicacionSirve('e', 'e.conductor_id')}
          AND e.lat BETWEEN ? AND ? AND e.lng BETWEEN ? AND ?
          AND e.conductor_id IS NOT ?
        LIMIT ${Math.max(1, Math.floor(tope))}`,
    )
    .bind(
      p.servicioId,
      p.zonaId,
      `-${MINUTOS_UBICACION_VIGENTE} minutes`,
      p.lat - dLat,
      p.lat + dLat,
      p.lng - dLng,
      p.lng + dLng,
      p.clienteId ?? null,
    )
    .all<{ conductor_id: string; lat: number; lng: number }>();
  return results
    .filter(
      (r) =>
        distanciaKm({ lat: Number(r.lat), lng: Number(r.lng) }, { lat: p.lat, lng: p.lng }) <= km,
    )
    .map((r) => r.conductor_id);
}

export type DisponibilidadCerca = {
  /** Hay al menos un conductor de este servicio conectado cerca. */
  hay: boolean;
  /** Sin nadie de este servicio: el otro (Moto ↔ Carro) si de ese sí hay; si no, null. */
  otro: 'moto' | 'carro' | null;
};

/** Lo que la cotización le dice al pasajero antes de pedir (Moto y Carro). */
export async function disponibilidadCerca(
  db: D1Database,
  p: {
    servicioId: string;
    zonaId: string;
    lat: number;
    lng: number;
    /** C-RADIO-OFERTA-PRECIO: el país y el largo del viaje cotizado, para su tope. */
    pais?: string | null;
    kmViaje?: number | null;
    /** C-REPARTO-SIN-ESPERAS: quien cotiza; si también conduce, no cuenta como su propio conductor. */
    clienteId?: string | null;
  },
): Promise<DisponibilidadCerca> {
  const cfg = await leerRadioOferta(db);
  // Lo más lejos que llegará la oferta de este viaje (el radio ya crecido): con nadie dentro, no hay.
  const tope = (servicio: string) =>
    radioDeLaOferta(cfg, {
      servicio,
      pais: p.pais,
      kmViaje: p.kmViaje,
      minutosBuscando: 0,
    }).topeKm;
  const base = {
    servicioId: p.servicioId,
    zonaId: p.zonaId,
    lat: p.lat,
    lng: p.lng,
    clienteId: p.clienteId,
  };
  const hay = await hayConductorCerca(db, { ...base, kmTope: tope(p.servicioId) });
  if (hay) return { hay, otro: null };
  const otro = OTRO.get(p.servicioId) ?? null;
  return {
    hay,
    otro:
      otro && (await hayConductorCerca(db, { ...base, servicioId: otro, kmTope: tope(otro) }))
        ? otro
        : null,
  };
}

/** «Avísame cuando haya uno»: una petición vigente por pasajero y servicio (la nueva reemplaza). */
export async function guardarAvisame(
  db: D1Database,
  p: { clienteId: string; servicioId: string; zonaId: string; lat: number; lng: number },
): Promise<{ venceEn: string }> {
  const vence = new Date(Date.now() + HORAS_AVISAME * 3_600_000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
  await db.batch([
    db
      .prepare(
        'DELETE FROM avisame_conductor WHERE cliente_id = ? AND servicio_id = ? AND avisado_en IS NULL',
      )
      .bind(p.clienteId, p.servicioId),
    db
      .prepare(
        `INSERT INTO avisame_conductor (id, cliente_id, servicio_id, zona_id, lat, lng, vence_en)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(nuevoId(), p.clienteId, p.servicioId, p.zonaId, p.lat, p.lng, vence),
  ]);
  return { venceEn: vence };
}

export function textoAvisame(idioma: 'es' | 'en', servicio: string) {
  const carro = servicio === 'carro';
  return idioma === 'en'
    ? {
        titulo: carro ? 'A car driver is near you now' : 'A motorcycle driver is near you now',
        cuerpo: 'Open Divoox and request your ride.',
      }
    : {
        titulo: carro ? 'Ya hay un Autodriver cerca' : 'Ya hay un Motodriver cerca',
        cuerpo: 'Abre Divoox y pide tu viaje.',
      };
}

/**
 * Tarea del reloj (con el despacho): avisa UNA vez a cada pasajero que pidió «Avísame» cuando aparece
 * un conductor de ese servicio cerca. Solo lee las peticiones vigentes (índice parcial); sin ninguna,
 * una lectura vacía.
 */
export async function vueltaAvisame(env: Env | undefined, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT id, cliente_id, servicio_id, zona_id, lat, lng FROM avisame_conductor
        WHERE avisado_en IS NULL AND vence_en > datetime('now') LIMIT 50`,
    )
    .all<{
      id: string;
      cliente_id: string;
      servicio_id: string;
      zona_id: string;
      lat: number;
      lng: number;
    }>();
  let avisados = 0;
  const cfg = results.length ? await leerRadioOferta(db) : null;
  for (const a of results) {
    const hay = await hayConductorCerca(db, {
      servicioId: a.servicio_id,
      zonaId: a.zona_id,
      lat: Number(a.lat),
      lng: Number(a.lng),
      clienteId: a.cliente_id,
      // C-RADIO-OFERTA-PRECIO: sin viaje todavía, el techo de su servicio en su país (lo más lejos que
      // llegaría una oferta). El país es el prefijo de la zona («VE-…», «US-…»).
      kmTope: cfg
        ? radioDeLaOferta(cfg, {
            servicio: a.servicio_id,
            pais: a.zona_id.slice(0, 2),
            kmViaje: null,
            minutosBuscando: 0,
          }).topeKm
        : undefined,
    });
    if (!hay) continue;
    // Marcar ANTES de avisar: dos vueltas a la vez no avisan dos veces.
    const r = await db
      .prepare(
        "UPDATE avisame_conductor SET avisado_en = datetime('now') WHERE id = ? AND avisado_en IS NULL",
      )
      .bind(a.id)
      .run();
    if (!r.meta.changes) continue;
    avisados++;
    if (env)
      await notificar(env, db, { id: a.cliente_id, app: 'cliente' }, (i) => ({
        ...textoAvisame(i === 'en' ? 'en' : 'es', a.servicio_id),
        datos: { tipo: 'conductor_cerca', servicio: a.servicio_id },
      })).catch((e: unknown) => console.error('avísame: aviso al pasajero', String(e)));
  }
  return avisados;
}

/**
 * ¿El viaje lleva 60 segundos o más buscando (desde la última vez que empezó a buscar) y nadie recibió
 * su oferta todavía? Una lectura por la clave del viaje.
 */
export async function sinOfertaTodavia(db: D1Database, operacionId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM operaciones o
        WHERE o.id = ?1 AND o.estado_general = 'buscando'
          AND COALESCE((SELECT MAX(e.creado_en) FROM eventos_operacion e
                         WHERE e.operacion_id = o.id AND e.estado_nuevo = 'buscando'), o.creado_en)
              <= datetime('now', ?2)
          AND NOT EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id)`,
    )
    .bind(operacionId, `-${SEGUNDOS_SIN_OFERTA} seconds`)
    .first();
  return f != null;
}

/** «2,5» / «2.5» con menos de 10 km; entero desde 10 km. Nunca menos de 0,1. */
export function kmAproximado(km: number, idioma: 'es' | 'en'): string {
  const n = Math.max(0.1, km);
  if (n >= 10) return String(Math.round(n));
  const uno = Math.round(n * 10) / 10;
  const t = Number.isInteger(uno) ? String(uno) : uno.toFixed(1);
  return idioma === 'es' ? t.replace('.', ',') : t;
}

/** El aviso de Camila (el mismo texto de la plantilla de WhatsApp, con los km puestos). */
export function textoClienteCerca(idioma: 'es' | 'en', km: number, instaladorViejo: boolean) {
  const def = plantillaAviso(
    instaladorViejo ? AVISO.clienteCercaActualiza : AVISO.clienteCerca,
    idioma,
  );
  return {
    titulo:
      idioma === 'en' ? 'A rider is waiting near you' : 'Hay un cliente esperando cerca de ti',
    cuerpo: textoAviso(def, [kmAproximado(km, idioma)]),
  };
}

/** C-INSTALADOR-VIEJO: la última entrada a Driver fue con el instalador directo sin número de tienda. */
export function esVersionViejaDriver(
  version: string | null | undefined,
  plataforma: string | null | undefined,
): boolean {
  // C-COMPUERTA-SOLO-ANDROID: a quien entró por la web o el iPhone no se le pide Google Play.
  if (!esPlataformaDelInstaladorViejo(plataforma)) return false;
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '');
  return m != null && esMenor([Number(m[1]), Number(m[2]), Number(m[3])], MINIMO_TIENDA);
}

/** Cuentas reales: ni de prueba, ni de ejemplo, ni de revisión de las tiendas, ni del equipo interno. */
export const CUENTA_REAL = (
  u: string,
) => `${u}.es_prueba = 0 AND ${correoNoDePruebaSql(`${u}.correo`)}
          AND NOT EXISTS (SELECT 1 FROM revisores rv WHERE rv.correo = ${u}.correo)
          AND NOT EXISTS (SELECT 1 FROM asignaciones_internas ai WHERE ai.usuario_id = ${u}.id)`;

export type ViajeSinOferta = {
  id: string;
  /** C-REPARTO-SIN-QUIEN-PIDE: quien pide el viaje; si también conduce, no se le llama. */
  clienteId?: string | null;
  servicioId: string;
  zonaId: string;
  lat: number;
  lng: number;
  pais: string | null;
  moneda: string | null;
  /** La comisión que el despacho le pide al conductor para ofrecerle ESTE viaje (0 si no rige). */
  comision: number;
  /**
   * C-RADIO-OFERTA-PRECIO: lo más lejos que llegará la oferta de ESTE viaje. Camila no llama a nadie
   * más lejos (antes no había tope: llamaba a desconectados a 12 km para un viaje corto).
   */
  kmTope?: number;
};

/**
 * Una tanda del llamado de Camila para un viaje que se quedó sin a quién ofrecerse. Si la tanda
 * anterior salió hace menos de 60 segundos, no hace nada (una lectura por la clave del viaje).
 * Devuelve a cuántos llamó.
 */
export async function llamarConductoresCerca(
  env: Env | undefined,
  db: D1Database,
  op: ViajeSinOferta,
): Promise<number> {
  const ajustes = await leerAjustesLlamado(db);
  if (!ajustes.encendido || ajustes.zonasApagadas.includes(op.zonaId)) return 0;
  const estado = await db
    .prepare(
      `SELECT MAX(tanda) AS tanda, MAX(creado_en) > datetime('now', ?2) AS reciente
         FROM llamados_cliente_cerca WHERE operacion_id = ?1`,
    )
    .bind(op.id, `-${SEGUNDOS_ENTRE_TANDAS} seconds`)
    .first<{ tanda: number | null; reciente: number | null }>();
  if (Number(estado?.reciente ?? 0) === 1) return 0;
  const tanda = Number(estado?.tanda ?? 0) + 1;
  // C-LLAMADO-SOLO-LOS-CERCANOS (16 dic 2026, base saturada): primero, barato, los `CERCANOS_POR_LLAMADO`
  // desconectados de esa ciudad (por su fila o por su cuenta, las dos por índice) más cerca de la
  // recogida que se pueden llamar ahora. Solo a ellos se les pregunta si el reparto los tomaría con
  // solo conectarse (la vista del reparto sin «conectado»), que cuesta decenas de lecturas por
  // conductor: antes se preguntaba por TODOS los de la ciudad, y en Guayana una tanda leía unas
  // 24.000 filas, una vez por minuto por cada viaje sin a quién ofrecerse.
  const { results: cerca } = await db
    .prepare(
      `SELECT d.usuario_id AS id FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
        WHERE d.usuario_id IN (SELECT usuario_id FROM repartidores WHERE zona_id = ?1 AND conectado = 0
                               UNION SELECT id FROM usuarios WHERE rol = 'repartidor' AND zona_id = ?1)
          AND ${zonaRealSql('d', 'u')} = ?1
          AND d.conectado = 0 AND d.lat IS NOT NULL AND d.lng IS NOT NULL
          AND ${CUENTA_REAL('u')}
          AND NOT EXISTS (SELECT 1 FROM llamados_bajas b WHERE b.usuario_id = d.usuario_id)
          AND NOT EXISTS (SELECT 1 FROM llamados_cliente_cerca l WHERE l.conductor_id = d.usuario_id
                AND (l.operacion_id = ?2 OR l.creado_en > datetime('now', ?3)))
          AND NOT EXISTS (SELECT 1 FROM llamados_conectarse c WHERE c.conductor_id = d.usuario_id
                AND c.creado_en > datetime('now', ?3))
          -- C-AGENTE-OFERTA: a quien el agente de oferta ya avisó hace poco no se le repite el aviso.
          AND NOT EXISTS (SELECT 1 FROM agente_oferta_avisos g WHERE g.conductor_id = d.usuario_id
                AND g.creado_en > datetime('now', ?3))
          AND d.usuario_id IS NOT ?7
        ORDER BY (d.lat - ?4) * (d.lat - ?4) + (d.lng - ?5) * (d.lng - ?5), d.usuario_id
        LIMIT ?6`,
    )
    .bind(
      op.zonaId,
      op.id,
      `-${MINUTOS_TOPE_CONDUCTOR} minutes`,
      op.lat,
      op.lng,
      CERCANOS_POR_LLAMADO,
      op.clienteId ?? null,
    )
    .all<{ id: string }>();
  if (!cerca.length) return 0;
  const { results } = await db
    .prepare(
      `WITH de_la_zona(id) AS MATERIALIZED (SELECT value FROM json_each(?5))
       SELECT DISTINCT a.conductor_id, d.lat, d.lng,
              (SELECT k.version FROM rastro_cuenta k WHERE k.usuario_id = a.conductor_id
                  AND k.app = 'repartidor' ORDER BY k.creado_en DESC, k.id DESC LIMIT 1) AS version,
              (SELECT k.plataforma FROM rastro_cuenta k WHERE k.usuario_id = a.conductor_id
                  AND k.app = 'repartidor' ORDER BY k.creado_en DESC, k.id DESC LIMIT 1) AS plataforma
         FROM (${sqlAptos(undefined, 'de_la_zona')}) a
         JOIN repartidores d ON d.usuario_id = a.conductor_id
         JOIN usuarios u ON u.id = a.conductor_id
        WHERE a.servicio_id = ?2 AND ${zonaRealSql('d', 'u')} = ?1
          AND d.conectado = 0 AND d.lat IS NOT NULL AND d.lng IS NOT NULL
          AND ${CUENTA_REAL('u')}
          AND NOT EXISTS (SELECT 1 FROM llamados_bajas b WHERE b.usuario_id = a.conductor_id)
          AND NOT EXISTS (SELECT 1 FROM llamados_cliente_cerca l WHERE l.conductor_id = a.conductor_id
                AND (l.operacion_id = ?3 OR l.creado_en > datetime('now', ?4)))
          AND NOT EXISTS (SELECT 1 FROM llamados_conectarse c WHERE c.conductor_id = a.conductor_id
                AND c.creado_en > datetime('now', ?4))
          AND NOT EXISTS (SELECT 1 FROM agente_oferta_avisos g WHERE g.conductor_id = a.conductor_id
                AND g.creado_en > datetime('now', ?4))
        LIMIT 200`,
    )
    .bind(
      op.zonaId,
      op.servicioId,
      op.id,
      `-${MINUTOS_TOPE_CONDUCTOR} minutes`,
      JSON.stringify(cerca.map((c) => c.id)),
    )
    .all<{
      conductor_id: string;
      lat: number;
      lng: number;
      version: string | null;
      plataforma: string | null;
    }>();
  if (!results.length) return 0;
  // C-SALDO-OFERTAS: la MISMA regla del despacho; a quien no le alcanza, no se lo llama.
  const sinSaldo =
    op.comision > 0 && op.pais && op.moneda
      ? await sinSaldoPara(
          db,
          results.map((r) => r.conductor_id),
          op.pais,
          op.moneda,
          op.comision,
        )
      : new Set<string>();
  const recogida = { lat: op.lat, lng: op.lng };
  const elegidos = results
    .filter((r) => !sinSaldo.has(r.conductor_id))
    .map((r) => ({
      id: r.conductor_id,
      km: distanciaKm({ lat: Number(r.lat), lng: Number(r.lng) }, recogida),
      viejo: esVersionViejaDriver(r.version, r.plataforma),
    }))
    .filter((c) => c.km <= Math.min(op.kmTope ?? KM_MAXIMO_OFERTA, KM_MAXIMO_OFERTA))
    .sort((a, b) => a.km - b.km || a.id.localeCompare(b.id))
    .slice(0, POR_TANDA);
  let llamados = 0;
  for (const c of elegidos) {
    // Apartar ANTES de avisar: la clave (viaje, conductor) no deja llamarlo dos veces por el mismo viaje.
    const r = await db
      .prepare(
        `INSERT OR IGNORE INTO llamados_cliente_cerca (operacion_id, conductor_id, tanda, km)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(op.id, c.id, tanda, Math.round(c.km * 10) / 10)
      .run();
    if (!r.meta.changes) continue;
    llamados++;
    if (!env) continue;
    const enviados = await notificar(env, db, { id: c.id, app: 'repartidor' }, (i) => ({
      ...textoClienteCerca(i === 'en' ? 'en' : 'es', c.km, c.viejo),
      datos: { tipo: 'cliente_cerca', servicio: op.servicioId },
    }))
      .then((x) => x.enviados)
      .catch((e: unknown) => {
        console.error('cliente cerca: aviso en la app', String(e));
        return 0;
      });
    // Sin avisos de Driver activos: por WhatsApp (la pieza única deja su motivo si no se puede).
    const canal =
      enviados > 0
        ? 'app'
        : `whatsapp:${await avisarClienteCercaPorWhatsapp(env, db, {
            usuarioId: c.id,
            viejo: c.viejo,
            operacionId: op.id,
            zonaId: op.zonaId,
            km: c.km,
          })}`;
    await db
      .prepare(
        'UPDATE llamados_cliente_cerca SET canal = ? WHERE operacion_id = ? AND conductor_id = ?',
      )
      .bind(canal, op.id, c.id)
      .run();
  }
  return llamados;
}

/**
 * C-PLANTILLA-UTILITY (6 dic 2026): cada aviso de cliente cerca con su reemplazo de UTILIDAD primero
 * y la plantilla vieja después. Cuando entre a main la pieza común de reemplazos, estos dos pares
 * pasan allá tal cual.
 */
export const PARES_UTILITY_CLIENTE_CERCA = [
  { vieja: AVISO.clienteCerca, utility: AVISO.viajeCerca },
  { vieja: AVISO.clienteCercaActualiza, utility: AVISO.viajeCercaVersion },
] as const;

/** La plantilla de UTILIDAD si Meta la tiene aprobada; si no, la vieja (la pieza única decide). */
export async function avisarClienteCercaPorWhatsapp(
  env: Env,
  db: D1Database,
  p: { usuarioId: string; viejo: boolean; operacionId: string; zonaId: string; km: number },
) {
  const par = PARES_UTILITY_CLIENTE_CERCA[p.viejo ? 1 : 0];
  let r: Awaited<ReturnType<typeof avisarPorWhatsapp>> = 'plantilla_no_aprobada';
  // El estado de cada plantilla sale de la copia guardada de Meta (sin pedirle nada por mensaje).
  for (const aviso of [par.utility, par.vieja]) {
    r = await avisarPorWhatsapp(env, db, {
      usuarioId: p.usuarioId,
      aviso,
      evento: `cliente-cerca:${p.operacionId}`,
      zonaId: p.zonaId,
      valores: (i) => [kmAproximado(p.km, i)],
    });
    if (r !== 'plantilla_no_aprobada') break;
  }
  return r;
}
