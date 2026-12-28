import { distanciaKm } from '@tumbite/compartido';
import { z } from 'zod';
import { sqlAptos } from './aprobadosNoElegibles';
import { zonaRealSql } from './cuentaPais';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { SQL_PUNTOS_ESPERA_MONTO } from './esperaPuntos';
import { comisionConductor, servicioFinancieroViaje } from './finanzas/conductor';
import { SQL_TARIFA_SERVICIO } from './finanzas/quienPaga';
import { horaDeCiudad } from './llamadoConectarse';
import { notificar } from './notificaciones';
import { sinSaldoPara } from './operaciones';
import { enviarSms, telefonoE164 } from './sms';
import {
  CUENTA_REAL,
  avisarClienteCercaPorWhatsapp,
  conductoresConectadosCerca,
} from './sinConductoresCerca';

/**
 * C-AGENTE-OFERTA (17 dic 2026, orden de Richard por Gerencia: «coloque un agente… que si ve que están
 * buscando, en un minuto, rápido, mande mensajes: hay carreras, que se activen las personas que tienen
 * la aplicación apagada, que tienen carro, que la prendan») — encendido en Venezuela.
 *
 * Va APARTE del despacho: no toca el radio, las rondas, el timbre, el bono ni la regla de un viaje por
 * conductor. Solo mira los viajes que siguen «buscando» y, si no hay cobertura, llama a conectarse a
 * conductores aprobados de ESE servicio y de esa ciudad que estén desconectados.
 *
 * Medido en producción (7 días hasta el 17 dic, ficha docs/investigaciones-rea/2026-12-17-avisos-de-alta-demanda.md
 * y nota de Gerencia): el aviso de «cliente cerca» de Camila solo sale cuando el despacho no tiene a
 * nadie elegible (no cuando las ofertas vencen o las rechazan), tarda 75 s de promedio, va de 5 en 5,
 * sin SMS, sin horario, sin tope diario (un conductor llegó a recibir 40 avisos en una semana) y le
 * avisa al Gerente nada. Se conectaron 2 a 4 de cada 100 avisados.
 *
 * Reglas:
 * - Cobertura que falta (`motivo`): a los `segundosBusqueda` (45) sin ningún conductor conectado cerca
 *   de ese servicio (`sin_conectados`), o a los `segundosSinRespuesta` (90) sin una oferta viva y con
 *   ofertas ya vencidas o rechazadas (`sin_respuesta`).
 * - Escalera: la notificación de la app, `porTanda` conductores por tanda y una tanda cada
 *   `segundosEntreTandas`, del más cercano al más lejos según su última ubicación, hasta `maxPorViaje`
 *   y `kmMaximo`. Si a los `minutosEscalada` (2) la cobertura sigue faltando, WhatsApp (la plantilla de
 *   siempre) y, si no sale, SMS a los `extrasPorViaje` más cercanos ya avisados; con tope por ciudad y
 *   día (`extrasPorZonaDia`) y los topes de gasto de siempre de cada canal. El SMS exige la casilla de
 *   SMS de la persona (C-SMS-CONSENTIMIENTO); el WhatsApp, su permiso.
 * - Que no moleste: como mucho un aviso por persona cada `minutosEntreAvisos` (contando también los de
 *   Camila) y `porPersonaDia` al día; nunca entre `silencioDesde` y `silencioHasta` (hora de la ciudad)
 *   salvo a quien trabaja a esa hora (tuvo ofertas en esa hora en los últimos 30 días); y quien apagó
 *   los avisos de mucha demanda en su Driver (`llamados_bajas`) no recibe nada.
 * - Gerente: «Hay N viajes de Carro esperando en Puerto Ordaz», por la app del Gerente y en su panel
 *   (`/agent/oferta`), como mucho uno cada `minutosGerente` por ciudad y servicio.
 * - Cada día, un resumen por ciudad de las horas en que falta oferta (`resumenDiarioOferta`).
 * - Se anota quién se conectó por el aviso (`conectado_en`, desde `anotarConexionPorLlamado`): hasta hoy
 *   no se podía medir.
 * Nunca dice «asistente virtual». Los textos son fijos y cortos (sin modelo de IA, sin gasto).
 * Mirar no escribe: una vuelta sin viajes buscando solo lee.
 */

export const CLAVE_AJUSTES_AGENTE = 'agente_oferta';
/** Servicios cuyo viaje espera a un conductor libre en la calle (los mismos del llamado a conectarse). */
export const SERVICIOS_AGENTE = ['moto', 'carro', 'envios'] as const;
export const MINUTOS_CUENTA_CONEXION_AGENTE = 90;
/** Un viaje que lleva más que esto buscando ya se cerró o se cerrará solo: el agente lo suelta. */
const MINUTOS_MAXIMOS_BUSCANDO = 20;
/** A cuántos desconectados, los más cercanos, se les mira si el reparto los tomaría (C-LLAMADO-SOLO-LOS-CERCANOS). */
const CERCANOS_A_MIRAR = 40;

export const esquemaAjustesAgente = z.object({
  /** Interruptor general. */
  encendido: z.boolean(),
  /** Países encendidos (todas sus ciudades salvo las apagadas). */
  paises: z.array(z.string().regex(/^[A-Z]{2}$/)).max(60),
  /** Ciudades encendidas aunque su país no lo esté. */
  zonasEncendidas: z.array(z.string().min(1).max(64)).max(300),
  /** Ciudades donde NO corre, aunque su país esté encendido. */
  zonasApagadas: z.array(z.string().min(1).max(64)).max(300),
  segundosBusqueda: z.number().int().min(20).max(300),
  segundosSinRespuesta: z.number().int().min(30).max(600),
  /**
   * Demanda real: cuántos viajes sin atender tiene que haber a la vez en esa ciudad y servicio para que
   * se avise. Además tiene que haber MÁS viajes esperando que conductores conectados cerca (si los
   * conectados alcanzan, no hay nada que pedirle a los desconectados).
   */
  minViajes: z.number().int().min(1).max(50),
  porTanda: z.number().int().min(1).max(20),
  segundosEntreTandas: z.number().int().min(20).max(600),
  maxPorViaje: z.number().int().min(1).max(100),
  kmMaximo: z.number().min(1).max(40),
  minutosEscalada: z.number().int().min(1).max(15),
  extrasPorViaje: z.number().int().min(0).max(10),
  extrasPorZonaDia: z.number().int().min(0).max(300),
  minutosEntreAvisos: z.number().int().min(10).max(1440),
  porPersonaDia: z.number().int().min(1).max(10),
  silencioDesde: z.number().int().min(0).max(23),
  silencioHasta: z.number().int().min(0).max(23),
  minutosGerente: z.number().int().min(5).max(240),
  /** Hora de la ciudad (0 a 23) a partir de la cual sale el resumen diario. */
  horaResumen: z.number().int().min(0).max(23),
});
export type AjustesAgente = z.infer<typeof esquemaAjustesAgente>;

export const AJUSTES_AGENTE_DE_FABRICA: AjustesAgente = {
  encendido: true,
  paises: ['VE'],
  zonasEncendidas: [],
  zonasApagadas: [],
  segundosBusqueda: 45,
  segundosSinRespuesta: 90,
  minViajes: 1,
  porTanda: 6,
  segundosEntreTandas: 45,
  maxPorViaje: 24,
  kmMaximo: 12,
  minutosEscalada: 2,
  extrasPorViaje: 3,
  extrasPorZonaDia: 30,
  minutosEntreAvisos: 120,
  porPersonaDia: 3,
  silencioDesde: 22,
  silencioHasta: 6,
  minutosGerente: 15,
  horaResumen: 7,
};

export async function leerAjustesAgente(db: D1Database): Promise<AjustesAgente> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_AGENTE)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_AGENTE_DE_FABRICA;
  try {
    const r = esquemaAjustesAgente.safeParse({
      ...AJUSTES_AGENTE_DE_FABRICA,
      ...(JSON.parse(f.valor) as object),
    });
    if (r.success) return r.data;
  } catch {
    // Ilegible: van los de fábrica.
  }
  return AJUSTES_AGENTE_DE_FABRICA;
}

export async function guardarAjustesAgente(db: D1Database, a: AjustesAgente) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_AJUSTES_AGENTE, JSON.stringify(esquemaAjustesAgente.parse(a)))
    .run();
}

/** ¿El agente corre en esta ciudad? (interruptor general, país o ciudad encendidos, y ciudad no apagada). */
export function agenteEncendidoEn(a: AjustesAgente, zonaId: string): boolean {
  if (!a.encendido || a.zonasApagadas.includes(zonaId)) return false;
  return a.zonasEncendidas.includes(zonaId) || a.paises.includes(zonaId.slice(0, 2).toUpperCase());
}

/** ¿Esta hora (0 a 23) cae en las horas de silencio? (con `desde` > `hasta` cruza la medianoche). */
export function enSilencio(
  a: Pick<AjustesAgente, 'silencioDesde' | 'silencioHasta'>,
  hora: number,
) {
  if (a.silencioDesde === a.silencioHasta) return false;
  return a.silencioDesde < a.silencioHasta
    ? hora >= a.silencioDesde && hora < a.silencioHasta
    : hora >= a.silencioDesde || hora < a.silencioHasta;
}

const NOMBRE_SERVICIO = {
  es: new Map([
    ['moto', 'Moto'],
    ['carro', 'Carro'],
    ['envios', 'Envíos'],
  ]),
  en: new Map([
    ['moto', 'Moto'],
    ['carro', 'Car'],
    ['envios', 'Deliveries'],
  ]),
};
export const nombreServicio = (servicio: string, idioma: 'es' | 'en') =>
  (idioma === 'en' ? NOMBRE_SERVICIO.en : NOMBRE_SERVICIO.es).get(servicio) ?? servicio;

/**
 * El aviso al conductor desconectado (nunca «asistente virtual»). Dice la verdad con el número REAL de
 * viajes que esperan ahora (Richard: «queda prohibido mandar mensajes mentirosos»): nunca «hay muchas».
 */
export function textoAvisoConductor(
  idioma: 'es' | 'en',
  servicio: string,
  zona: string,
  n: number,
) {
  const s = nombreServicio(servicio, idioma);
  return idioma === 'en'
    ? {
        titulo: `${n} ${s} ${n === 1 ? 'ride is' : 'rides are'} waiting in ${zona} right now`,
        cuerpo: `${n === 1 ? 'A rider is' : `${n} riders are`} waiting for a ${s} ride in ${zona}. Open Divoox Driver and go online if you can take ${n === 1 ? 'it' : 'them'}.`,
      }
    : {
        titulo: `Hay ${n} ${n === 1 ? 'viaje' : 'viajes'} de ${s} esperando en ${zona} ahora`,
        cuerpo: `${n === 1 ? 'Hay un cliente esperando' : `Hay ${n} clientes esperando`} un viaje de ${s} en ${zona}. Abre Divoox Driver y conéctate si puedes tomarlo${n === 1 ? '' : 's'}.`,
      };
}

/** El SMS: un solo mensaje, sin acentos ni montos (compuerta de SMS Venezuela), con el número real. */
export function textoSmsAgente(servicio: string, zona: string, n: number) {
  const s = nombreServicio(servicio, 'es');
  return `Divoox: hay ${n} ${n === 1 ? 'viaje' : 'viajes'} de ${s} esperando en ${zona} ahora. Abre Divoox Driver y conectate.`;
}

/** El aviso al Gerente de la ciudad. */
export function textoAvisoGerente(idioma: 'es' | 'en', servicio: string, zona: string, n: number) {
  const s = nombreServicio(servicio, idioma);
  return idioma === 'en'
    ? {
        titulo: `${n} ${s} ${n === 1 ? 'request is' : 'requests are'} waiting in ${zona}`,
        cuerpo: `Riders are waiting for a ${s} driver in ${zona}. Call your drivers so they go online.`,
      }
    : {
        titulo: `Hay ${n} ${n === 1 ? 'viaje' : 'viajes'} de ${s} esperando en ${zona}`,
        cuerpo: `Hay clientes esperando conductor de ${s} en ${zona}. Llama a tu gente para que se conecte.`,
      };
}

const sqlFecha = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);
const aFecha = (s: string) => new Date(`${s.replace(' ', 'T')}Z`);

type ViajeBuscando = {
  cliente_id: string | null;
  id: string;
  servicio_id: string;
  zona_id: string;
  zona: string;
  zona_horaria: string;
  pais: string | null;
  moneda: string | null;
  origen_lat: number;
  origen_lng: number;
  total: number | null;
  tarifa_servicio: number;
  puntos_monto: number;
  segundos: number;
  ofertas: number;
  viva: number;
  avisados: number;
  ultimo_aviso: string | null;
};

export type ResultadoAgente = {
  viajes: number;
  conCobertura: number;
  avisados: number;
  escalados: number;
  gerentes: number;
};

/** Los viajes que llevan lo bastante buscando para que el agente los mire (una lectura por índice). */
async function viajesBuscando(db: D1Database, a: AjustesAgente): Promise<ViajeBuscando[]> {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.cliente_id, o.servicio_id, o.zona_id, z.nombre AS zona, z.zona_horaria, z.pais,
              q.moneda, v.origen_lat, v.origen_lng, q.total,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio, ${SQL_PUNTOS_ESPERA_MONTO} AS puntos_monto,
              CAST((julianday('now') - julianday(COALESCE((SELECT MAX(e.creado_en) FROM eventos_operacion e
                 WHERE e.operacion_id = o.id AND e.estado_nuevo = 'buscando'), o.creado_en))) * 86400 AS INTEGER) AS segundos,
              (SELECT COUNT(*) FROM ofertas_operacion f WHERE f.operacion_id = o.id) AS ofertas,
              EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.operacion_id = o.id AND f.estado = 'ofrecida') AS viva,
              (SELECT COUNT(*) FROM agente_oferta_avisos g WHERE g.operacion_id = o.id) AS avisados,
              (SELECT MAX(g.creado_en) FROM agente_oferta_avisos g WHERE g.operacion_id = o.id) AS ultimo_aviso
         FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id
         JOIN zonas z ON z.id = o.zona_id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE o.estado_general = 'buscando'
          AND o.servicio_id IN (${SERVICIOS_AGENTE.map(() => '?').join(', ')})
          AND v.programado_para IS NULL AND v.conductor_preferido_id IS NULL
          AND o.creado_en > datetime('now', '-${MINUTOS_MAXIMOS_BUSCANDO + 40} minutes')
        ORDER BY o.creado_en
        LIMIT 40`,
    )
    .bind(...SERVICIOS_AGENTE)
    .all<ViajeBuscando>();
  return results.filter(
    (v) =>
      Number(v.segundos) >= a.segundosBusqueda &&
      Number(v.segundos) <= MINUTOS_MAXIMOS_BUSCANDO * 60 &&
      agenteEncendidoEn(a, v.zona_id),
  );
}

/**
 * Lo que falta de cobertura: por qué el agente llama (o `motivo: null` si el despacho va bien) y los
 * conductores CONECTADOS cerca de esa recogida (con ellos se calcula si la demanda es real).
 */
async function motivoSinCobertura(
  db: D1Database,
  a: AjustesAgente,
  v: ViajeBuscando,
): Promise<{ motivo: 'sin_conectados' | 'sin_respuesta' | null; conectados: string[] }> {
  const conectados = await conductoresConectadosCerca(db, {
    servicioId: v.servicio_id,
    zonaId: v.zona_id,
    lat: Number(v.origen_lat),
    lng: Number(v.origen_lng),
    kmTope: a.kmMaximo,
    clienteId: v.cliente_id,
  });
  if (conectados.length === 0) return { motivo: 'sin_conectados', conectados };
  if (Number(v.segundos) >= a.segundosSinRespuesta && Number(v.ofertas) > 0 && !Number(v.viva))
    return { motivo: 'sin_respuesta', conectados };
  return { motivo: null, conectados };
}

/** Las cifras que justifican un aviso: se guardan con cada uno para poder revisarlo después. */
export type CifrasDemanda = {
  /** Viajes sin atender AHORA en esa ciudad y servicio (los que el agente cuenta como demanda). */
  viajes: number;
  /** Conductores conectados cerca de esas recogidas. */
  conectados: number;
  /** El mínimo que se calculó: max(`minViajes`, conectados + 1). Hay demanda real si viajes ≥ mínimo. */
  minimo: number;
};

/** Las cifras de la demanda de una ciudad y servicio. Pura. */
export function cifrasDeDemanda(
  a: AjustesAgente,
  viajes: number,
  conectados: number,
): CifrasDemanda {
  return { viajes, conectados, minimo: Math.max(a.minViajes, conectados + 1) };
}
/** ¿La demanda es real? Más viajes sin atender que conectados cerca, y al menos `minViajes`. Pura. */
export const hayDemandaReal = (c: CifrasDemanda) => c.viajes >= c.minimo;

/**
 * C-AGENTE-OFERTA · RITMO (17 dic 2026, Gerencia: «Probar timbre de la zona» saturó la base de producción
 * con 84 conductores de un golpe, 111 errores «overloaded» en un minuto; ver C-BASE-OCUPADA y
 * C-RELOJ-LIVIANO). El agente nunca avisa «a todos de una»: cada vuelta del reloj (cada minuto) manda
 * como mucho `maxAvisosPorVuelta` avisos y `maxEscaladosPorVuelta` SMS/WhatsApp, de UNO en UNO (nunca
 * dos escrituras a la vez), con una pausa entre uno y otro, y mira candidatos de como mucho
 * `maxViajesConTanda` viajes. Lo que no cabe espera a la vuelta siguiente (cada aviso se aparta antes de
 * mandarse, así que nadie recibe dos). Si la vuelta pasa de `presupuestoMs`, corta y sigue en la próxima.
 * La petición del reloj va entera bajo waitUntil (app.ts), así que una vuelta lenta no se corta a medias.
 */
export const RITMO_AGENTE = {
  maxViajesConTanda: 3,
  maxAvisosPorVuelta: 12,
  maxEscaladosPorVuelta: 4,
  pausaMs: 150,
  presupuestoMs: 6000,
};

type Turno = { avisos: number; escalados: number; tandas: number; inicio: number };
const pausa = (ms: number) =>
  ms > 0 ? new Promise<void>((ok) => setTimeout(ok, ms)) : Promise.resolve();
const sinTiempo = (t: Turno) => Date.now() - t.inicio > RITMO_AGENTE.presupuestoMs;

type Candidato = { id: string; km: number; habitual: boolean };

/**
 * Los desconectados de esa ciudad y servicio a quienes se puede avisar ahora, del más cercano al más
 * lejos según su última ubicación. Primero lo barato (los más cercanos que no se pueden descartar sin
 * leer la vista del reparto), después la vista solo sobre ellos.
 */
export async function candidatosAgente(
  db: D1Database,
  a: AjustesAgente,
  v: ViajeBuscando,
  ahora: Date,
): Promise<Candidato[]> {
  const ventana = `-${a.minutosEntreAvisos} minutes`;
  const { results: cerca } = await db
    .prepare(
      `SELECT d.usuario_id AS id FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
        WHERE d.usuario_id IN (SELECT usuario_id FROM repartidores WHERE zona_id = ?1 AND conectado = 0
                               UNION SELECT id FROM usuarios WHERE rol = 'repartidor' AND zona_id = ?1)
          AND ${zonaRealSql('d', 'u')} = ?1
          AND d.conectado = 0 AND d.lat IS NOT NULL AND d.lng IS NOT NULL
          AND ${CUENTA_REAL('u')}
          AND NOT EXISTS (SELECT 1 FROM llamados_bajas b WHERE b.usuario_id = d.usuario_id)
          AND NOT EXISTS (SELECT 1 FROM agente_oferta_avisos g WHERE g.conductor_id = d.usuario_id
                AND (g.operacion_id = ?2 OR g.creado_en > datetime('now', ?3)))
          AND NOT EXISTS (SELECT 1 FROM llamados_cliente_cerca l WHERE l.conductor_id = d.usuario_id
                AND (l.operacion_id = ?2 OR l.creado_en > datetime('now', ?3)))
          AND NOT EXISTS (SELECT 1 FROM llamados_conectarse c WHERE c.conductor_id = d.usuario_id
                AND c.creado_en > datetime('now', ?3))
          AND (SELECT COUNT(*) FROM agente_oferta_avisos g WHERE g.conductor_id = d.usuario_id
                AND g.creado_en > datetime('now', '-1 day')) < ?7
          AND d.usuario_id IS NOT ?8 -- C-REPARTO-SIN-QUIEN-PIDE
        ORDER BY (d.lat - ?4) * (d.lat - ?4) + (d.lng - ?5) * (d.lng - ?5), d.usuario_id
        LIMIT ?6`,
    )
    .bind(
      v.zona_id,
      v.id,
      ventana,
      Number(v.origen_lat),
      Number(v.origen_lng),
      CERCANOS_A_MIRAR,
      a.porPersonaDia,
      v.cliente_id,
    )
    .all<{ id: string }>();
  if (!cerca.length) return [];
  const ids = JSON.stringify(cerca.map((c) => c.id));
  const { results } = await db
    .prepare(
      `WITH de_la_zona(id) AS MATERIALIZED (SELECT value FROM json_each(?3))
       SELECT DISTINCT a.conductor_id, d.lat, d.lng
         FROM (${sqlAptos(undefined, 'de_la_zona')}) a
         JOIN repartidores d ON d.usuario_id = a.conductor_id
        WHERE a.servicio_id = ?2 AND a.zona_id = ?1
        LIMIT 200`,
    )
    .bind(v.zona_id, v.servicio_id, ids)
    .all<{ conductor_id: string; lat: number; lng: number }>();
  if (!results.length) return [];
  // C-SALDO-OFERTAS: a quien no le alcanza el saldo para la comisión no se le llama (igual no podría aceptar).
  let sinSaldo = new Set<string>();
  if (v.total != null && v.moneda && v.pais) {
    const comision = await comisionConductor(db, {
      servicio: servicioFinancieroViaje(v.servicio_id),
      pais: v.pais,
      ciudad: v.zona_id,
      moneda: v.moneda,
      valor: Number(v.total) - Number(v.tarifa_servicio ?? 0),
    })
      .then((c) => Math.max(0, (c?.monto ?? 0) - Number(v.puntos_monto ?? 0)))
      .catch(() => 0);
    if (comision > 0)
      sinSaldo = await sinSaldoPara(
        db,
        results.map((r) => r.conductor_id),
        v.pais,
        v.moneda,
        comision,
      );
  }
  const recogida = { lat: Number(v.origen_lat), lng: Number(v.origen_lng) };
  const horaAviso = horaDeCiudad(v.zona_horaria, ahora);
  const silencio = enSilencio(a, horaAviso);
  const habituales = await horasHabituales(
    db,
    results.map((r) => r.conductor_id),
    v.zona_horaria,
  );
  const cerca2 = results
    .filter((r) => !sinSaldo.has(r.conductor_id))
    .map((r) => ({
      id: r.conductor_id,
      km: distanciaKm({ lat: Number(r.lat), lng: Number(r.lng) }, recogida),
      habitual: trabajaEnLaHora(habituales.get(r.conductor_id), horaAviso),
    }))
    .filter((c) => c.km <= a.kmMaximo)
    // Nunca de madrugada, salvo a quien trabaja a esa hora.
    .filter((c) => !silencio || c.habitual);
  // Del más cercano al más lejos; dentro del mismo kilómetro, primero quien suele trabajar a esta hora.
  return cerca2.sort(
    (x, y) =>
      Math.floor(x.km) - Math.floor(y.km) ||
      Number(y.habitual) - Number(x.habitual) ||
      x.km - y.km ||
      x.id.localeCompare(y.id),
  );
}

/** Las horas locales (0 a 23) en que cada conductor recibió ofertas en los últimos 30 días. */
export async function horasHabituales(
  db: D1Database,
  ids: string[],
  zonaHoraria: string,
): Promise<Map<string, Set<number>>> {
  const m = new Map<string, Set<number>>();
  if (!ids.length) return m;
  const { results } = await db
    .prepare(
      `SELECT conductor_id, creada_en FROM ofertas_operacion
        WHERE conductor_id IN (SELECT value FROM json_each(?))
          AND creada_en > datetime('now', '-30 days') LIMIT 3000`,
    )
    .bind(JSON.stringify(ids))
    .all<{ conductor_id: string; creada_en: string }>();
  for (const r of results) {
    const h = horaDeCiudad(zonaHoraria, aFecha(r.creada_en));
    (m.get(r.conductor_id) ?? m.set(r.conductor_id, new Set()).get(r.conductor_id)!).add(h);
  }
  return m;
}

/** ¿Trabaja a esa hora? (la hora misma o la de al lado). */
export const trabajaEnLaHora = (horas: Set<number> | undefined, hora: number) =>
  Boolean(horas && (horas.has(hora) || horas.has((hora + 23) % 24) || horas.has((hora + 1) % 24)));

/** Una vuelta del reloj (cada minuto): llama a conectarse donde falta cobertura. */
export async function vueltaAgenteOferta(
  env: Env | undefined,
  db: D1Database,
  ahora = new Date(),
): Promise<ResultadoAgente> {
  const r: ResultadoAgente = { viajes: 0, conCobertura: 0, avisados: 0, escalados: 0, gerentes: 0 };
  const a = await leerAjustesAgente(db);
  if (!a.encendido) return r;
  const turno: Turno = { avisos: 0, escalados: 0, tandas: 0, inicio: Date.now() };
  const viajes = await viajesBuscando(db, a);
  // Primero se mira TODO lo que espera: la demanda es de la ciudad y el servicio, no de un viaje suelto.
  const piscinas = new Map<
    string,
    {
      v: ViajeBuscando;
      sinAtender: { v: ViajeBuscando; motivo: string }[];
      conectados: Set<string>;
    }
  >();
  for (const v of viajes) {
    r.viajes++;
    const { motivo, conectados } = await motivoSinCobertura(db, a, v);
    if (!motivo) {
      r.conCobertura++;
      continue;
    }
    const clave = `${v.zona_id}|${v.servicio_id}`;
    const p = piscinas.get(clave) ?? { v, sinAtender: [], conectados: new Set<string>() };
    p.sinAtender.push({ v, motivo });
    for (const id of conectados) p.conectados.add(id);
    piscinas.set(clave, p);
  }
  for (const p of piscinas.values()) {
    const cifras = cifrasDeDemanda(a, p.sinAtender.length, p.conectados.size);
    // Sin demanda real no sale NINGÚN aviso (ni a los conductores ni al Gerente).
    if (!hayDemandaReal(cifras)) continue;
    for (const { v, motivo } of p.sinAtender) {
      // La tanda de la escalera: la siguiente solo después de `segundosEntreTandas`.
      const ultimo = v.ultimo_aviso ? aFecha(v.ultimo_aviso).getTime() : 0;
      const tocaTanda =
        Number(v.avisados) < a.maxPorViaje &&
        ahora.getTime() - ultimo >= a.segundosEntreTandas * 1000;
      if (tocaTanda && turno.tandas < RITMO_AGENTE.maxViajesConTanda && !sinTiempo(turno)) {
        turno.tandas++;
        r.avisados += await avisarTanda(env, db, a, v, motivo, cifras, ahora, turno);
      }
      // Sin avisos previos no hay nada que escalar: ahorra dos lecturas por viaje y por minuto.
      if (Number(v.avisados) > 0)
        r.escalados += await escalarViaje(env, db, a, v, cifras, ahora, turno);
    }
    r.gerentes += await avisarGerentes(env, db, a, p.v, cifras.viajes);
  }
  return r;
}

/** Una tanda de la escalera: la notificación de la app a los `porTanda` más cercanos. */
async function avisarTanda(
  env: Env | undefined,
  db: D1Database,
  a: AjustesAgente,
  v: ViajeBuscando,
  motivo: string,
  cifras: CifrasDemanda,
  ahora: Date,
  turno: Turno,
): Promise<number> {
  const quedan = a.maxPorViaje - Number(v.avisados);
  const cupoVuelta = RITMO_AGENTE.maxAvisosPorVuelta - turno.avisos;
  if (cupoVuelta <= 0) return 0;
  const elegidos = (await candidatosAgente(db, a, v, ahora)).slice(
    0,
    Math.min(a.porTanda, quedan, cupoVuelta),
  );
  let n = 0;
  for (const c of elegidos) {
    if (sinTiempo(turno)) break;
    // Uno por uno y con pausa: nunca una ráfaga de escrituras (C-BASE-OCUPADA).
    if (n > 0) await pausa(RITMO_AGENTE.pausaMs);
    // Apartar ANTES de avisar: la clave (viaje, conductor) no deja avisar dos veces por el mismo viaje.
    const ap = await db
      .prepare(
        `INSERT OR IGNORE INTO agente_oferta_avisos
           (operacion_id, conductor_id, zona_id, servicio_id, motivo, km, creado_en,
            viajes_esperando, conectados_cerca, minimo, segundos_viaje, texto)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        v.id,
        c.id,
        v.zona_id,
        v.servicio_id,
        motivo,
        Math.round(c.km * 10) / 10,
        sqlFecha(ahora),
        cifras.viajes,
        cifras.conectados,
        cifras.minimo,
        Number(v.segundos),
        textoAvisoConductor('es', v.servicio_id, v.zona, cifras.viajes).titulo,
      )
      .run();
    if (!ap.meta.changes) continue;
    n++;
    turno.avisos++;
    if (!env) continue;
    const enviados = await notificar(env, db, { id: c.id, app: 'repartidor' }, (i) => ({
      ...textoAvisoConductor(i === 'en' ? 'en' : 'es', v.servicio_id, v.zona, cifras.viajes),
      datos: { tipo: 'cliente_cerca', servicio: v.servicio_id },
    }))
      .then((x) => x.enviados)
      .catch((e: unknown) => {
        console.error('agente de oferta: aviso en la app', String(e));
        return 0;
      });
    await db
      .prepare(
        'UPDATE agente_oferta_avisos SET canal = ? WHERE operacion_id = ? AND conductor_id = ?',
      )
      .bind(enviados > 0 ? 'app' : 'sin_app', v.id, c.id)
      .run();
  }
  return n;
}

/**
 * Si a los `minutosEscalada` del primer aviso la cobertura sigue faltando: WhatsApp y, si no sale, SMS
 * a los más cercanos ya avisados, con topes por viaje y por ciudad y día. Devuelve cuántos.
 */
async function escalarViaje(
  env: Env | undefined,
  db: D1Database,
  a: AjustesAgente,
  v: ViajeBuscando,
  cifras: CifrasDemanda,
  ahora: Date,
  turno: Turno,
): Promise<number> {
  if (!env || a.extrasPorViaje === 0) return 0;
  if (turno.escalados >= RITMO_AGENTE.maxEscaladosPorVuelta || sinTiempo(turno)) return 0;
  const f = await db
    .prepare(
      `SELECT MIN(creado_en) AS primero, SUM(escalado_en IS NOT NULL) AS extras
         FROM agente_oferta_avisos WHERE operacion_id = ?`,
    )
    .bind(v.id)
    .first<{ primero: string | null; extras: number | null }>();
  if (!f?.primero) return 0;
  if (ahora.getTime() - aFecha(f.primero).getTime() < a.minutosEscalada * 60_000) return 0;
  const faltan = a.extrasPorViaje - Number(f.extras ?? 0);
  if (faltan <= 0) return 0;
  const dia = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM agente_oferta_avisos
        WHERE zona_id = ? AND escalado_en > datetime('now', '-1 day')`,
    )
    .bind(v.zona_id)
    .first<{ n: number }>();
  const cupo = Math.min(
    faltan,
    a.extrasPorZonaDia - Number(dia?.n ?? 0),
    RITMO_AGENTE.maxEscaladosPorVuelta - turno.escalados,
  );
  if (cupo <= 0) return 0;
  const { results } = await db
    .prepare(
      `SELECT g.conductor_id, g.km, u.telefono, u.idioma FROM agente_oferta_avisos g
         JOIN usuarios u ON u.id = g.conductor_id
        WHERE g.operacion_id = ? AND g.escalado_en IS NULL AND g.conectado_en IS NULL
          AND NOT EXISTS (SELECT 1 FROM llamados_bajas b WHERE b.usuario_id = g.conductor_id)
        ORDER BY g.km, g.conductor_id LIMIT ?`,
    )
    .bind(v.id, cupo)
    .all<{ conductor_id: string; km: number; telefono: string | null; idioma: string | null }>();
  let n = 0;
  for (const c of results) {
    if (sinTiempo(turno)) break;
    if (n > 0) await pausa(RITMO_AGENTE.pausaMs);
    // Apartar antes de mandar: una persona, una escalada por viaje.
    const ap = await db
      .prepare(
        `UPDATE agente_oferta_avisos SET escalado_en = ?, escalado_canal = 'pendiente'
          WHERE operacion_id = ? AND conductor_id = ? AND escalado_en IS NULL`,
      )
      .bind(sqlFecha(ahora), v.id, c.conductor_id)
      .run();
    if (!ap.meta.changes) continue;
    n++;
    turno.escalados++;
    let canal: string;
    const w = await avisarClienteCercaPorWhatsapp(env, db, {
      usuarioId: c.conductor_id,
      viejo: false,
      operacionId: v.id,
      zonaId: v.zona_id,
      km: Number(c.km),
    });
    if (w === 'enviado') canal = 'whatsapp';
    else if (w !== 'repetido' && telefonoE164(c.telefono)) {
      const sms = await enviarSms(env, db, {
        usuarioId: c.conductor_id,
        pedidoId: null,
        tipo: 'agente_oferta',
        telefono: c.telefono,
        texto: textoSmsAgente(v.servicio_id, v.zona, cifras.viajes),
      }).catch((e: unknown) => {
        console.error('agente de oferta: SMS', String(e));
        return false;
      });
      canal = sms ? 'sms' : `ninguno:${w}`;
    } else canal = `ninguno:${w}`;
    await db
      .prepare(
        'UPDATE agente_oferta_avisos SET escalado_canal = ? WHERE operacion_id = ? AND conductor_id = ?',
      )
      .bind(canal, v.id, c.conductor_id)
      .run();
  }
  return n;
}

/** Los Gerentes de Zona de una ciudad (cargos vigentes). */
async function gerentesDe(db: D1Database, zonaId: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT usuario_id FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL LIMIT 10`,
    )
    .bind(zonaId)
    .all<{ usuario_id: string }>();
  return results.map((r) => r.usuario_id);
}

/**
 * «Hay N viajes de Carro esperando en Puerto Ordaz»: al Gerente de la ciudad, como mucho uno cada
 * `minutosGerente` por ciudad y servicio. Devuelve cuántos Gerentes avisó.
 */
async function avisarGerentes(
  env: Env | undefined,
  db: D1Database,
  a: AjustesAgente,
  v: ViajeBuscando,
  n: number,
): Promise<number> {
  const reciente = await db
    .prepare(
      `SELECT 1 AS si FROM agente_oferta_gerentes WHERE zona_id = ? AND servicio_id = ?
          AND creado_en > datetime('now', ?)`,
    )
    .bind(v.zona_id, v.servicio_id, `-${a.minutosGerente} minutes`)
    .first();
  if (reciente) return 0;
  await db
    .prepare(
      'INSERT INTO agente_oferta_gerentes (id, zona_id, servicio_id, viajes) VALUES (?, ?, ?, ?)',
    )
    .bind(nuevoId(), v.zona_id, v.servicio_id, n)
    .run();
  if (!env) return 0;
  let avisados = 0;
  for (const g of await gerentesDe(db, v.zona_id)) {
    const e = await notificar(env, db, { id: g, app: 'repartidor' }, (i) => ({
      ...textoAvisoGerente(i === 'en' ? 'en' : 'es', v.servicio_id, v.zona, n),
      datos: { tipo: 'oferta_zona', servicio: v.servicio_id },
    })).catch((err: unknown) => {
      console.error('agente de oferta: aviso al Gerente', String(err));
      return null;
    });
    if (e) avisados++;
  }
  return avisados;
}

// ───────────────────────────── Resumen diario por ciudad ─────────────────────────────

export type HoraSinOferta = {
  servicio: string;
  desde: number;
  hasta: number;
  viajes: number;
  perdidos: number;
};

/** Une horas seguidas en tramos: [7, 8, 9] → { desde: 7, hasta: 10 }. */
export function tramos(horas: number[]): { desde: number; hasta: number }[] {
  const orden = [...new Set(horas)].sort((x, y) => x - y);
  const r: { desde: number; hasta: number }[] = [];
  for (const h of orden) {
    const u = r.at(-1);
    if (u && u.hasta === h) u.hasta = h + 1;
    else r.push({ desde: h, hasta: h + 1 });
  }
  return r;
}

/** «7 a 9 a. m.» / «8 a 10 p. m.» en una frase corta; en inglés «7–9 AM». */
export function horaTexto(h: number, idioma: 'es' | 'en') {
  const n = ((h % 24) + 24) % 24;
  const doce = n % 12 === 0 ? 12 : n % 12;
  const sufijo = n < 12 ? 'AM' : 'PM';
  return idioma === 'en' ? `${doce} ${sufijo}` : `${doce} ${n < 12 ? 'a. m.' : 'p. m.'}`;
}

/**
 * Las horas del día (hora de la ciudad) en que falta oferta de cada servicio en los últimos 7 días: al
 * menos `minimoViajes` viajes en esa hora y `proporcion` o más de ellos perdidos (cancelados por el
 * pasajero o sin conductor).
 */
export async function horasSinOferta(
  db: D1Database,
  zonaId: string,
  zonaHoraria: string,
  opciones: { minimoViajes?: number; proporcion?: number; dias?: number } = {},
  ahora = new Date(),
): Promise<HoraSinOferta[]> {
  const minimo = opciones.minimoViajes ?? 3;
  const proporcion = opciones.proporcion ?? 0.6;
  const { results } = await db
    .prepare(
      `SELECT servicio_id, estado_general, creado_en FROM operaciones
        WHERE zona_id = ? AND servicio_id IN (${SERVICIOS_AGENTE.map(() => '?').join(', ')})
          AND estado_general IN ('terminada', 'cancelada', 'sin_conductor')
          AND creado_en > ? LIMIT 5000`,
    )
    .bind(
      zonaId,
      ...SERVICIOS_AGENTE,
      sqlFecha(new Date(ahora.getTime() - (opciones.dias ?? 7) * 86_400_000)),
    )
    .all<{ servicio_id: string; estado_general: string; creado_en: string }>();
  const cuenta = new Map<string, { viajes: number; perdidos: number }>();
  for (const f of results) {
    const hora = horaDeCiudad(zonaHoraria, aFecha(f.creado_en));
    const k = `${f.servicio_id}|${hora}`;
    const c = cuenta.get(k) ?? { viajes: 0, perdidos: 0 };
    c.viajes++;
    if (f.estado_general !== 'terminada') c.perdidos++;
    cuenta.set(k, c);
  }
  const salida: HoraSinOferta[] = [];
  for (const servicio of SERVICIOS_AGENTE) {
    const malas = [...cuenta.entries()]
      .filter(
        ([k, c]) =>
          k.startsWith(`${servicio}|`) && c.viajes >= minimo && c.perdidos / c.viajes >= proporcion,
      )
      .map(([k, c]) => ({ hora: Number(k.split('|')[1]), ...c }));
    for (const t of tramos(malas.map((m) => m.hora))) {
      const dentro = malas.filter((m) => m.hora >= t.desde && m.hora < t.hasta);
      salida.push({
        servicio,
        desde: t.desde,
        hasta: t.hasta,
        viajes: dentro.reduce((s, m) => s + m.viajes, 0),
        perdidos: dentro.reduce((s, m) => s + m.perdidos, 0),
      });
    }
  }
  return salida;
}

export function textoResumen(idioma: 'es' | 'en', zona: string, horas: HoraSinOferta[]) {
  const porServicio = new Map<string, HoraSinOferta[]>();
  for (const h of horas) porServicio.set(h.servicio, [...(porServicio.get(h.servicio) ?? []), h]);
  const partes = [...porServicio.entries()].map(([s, hs]) => {
    const tramosTxt = hs
      .map((h) => `${horaTexto(h.desde, idioma)}–${horaTexto(h.hasta, idioma)}`)
      .join(idioma === 'en' ? ', ' : ', ');
    return `${nombreServicio(s, idioma)}: ${tramosTxt}`;
  });
  return idioma === 'en'
    ? {
        titulo: `Hours short of drivers in ${zona}`,
        cuerpo: `In the last 7 days most requests were lost at these hours. ${partes.join('. ')}. Call your drivers so they go online then.`,
      }
    : {
        titulo: `Horas con pocos conductores en ${zona}`,
        cuerpo: `En los últimos 7 días se perdieron la mayoría de los viajes en estas horas. ${partes.join('. ')}. Llama a tu gente para que se conecte a esas horas.`,
      };
}

/**
 * Tarea del reloj (cada hora): el resumen del día de cada ciudad con el agente encendido, una sola vez
 * por ciudad y día (llave en `agente_oferta_resumen`), a partir de la `horaResumen` de la ciudad.
 */
export async function resumenDiarioOferta(
  env: Env | undefined,
  db: D1Database,
  ahora = new Date(),
): Promise<number> {
  const a = await leerAjustesAgente(db);
  if (!a.encendido) return 0;
  const { results: zonas } = await db
    .prepare('SELECT id, nombre, zona_horaria FROM zonas WHERE activa = 1 LIMIT 200')
    .all<{ id: string; nombre: string; zona_horaria: string }>();
  let hechos = 0;
  for (const z of zonas) {
    if (!agenteEncendidoEn(a, z.id)) continue;
    if (horaDeCiudad(z.zona_horaria, ahora) < a.horaResumen) continue;
    const dia = fechaDeCiudad(z.zona_horaria, ahora);
    const ya = await db
      .prepare('SELECT 1 AS si FROM agente_oferta_resumen WHERE zona_id = ? AND dia = ?')
      .bind(z.id, dia)
      .first();
    if (ya) continue;
    const horas = await horasSinOferta(db, z.id, z.zona_horaria, {}, ahora);
    const es = textoResumen('es', z.nombre, horas);
    const en = textoResumen('en', z.nombre, horas);
    const ap = await db
      .prepare(
        `INSERT OR IGNORE INTO agente_oferta_resumen (zona_id, dia, horas_json, texto_es, texto_en)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        z.id,
        dia,
        JSON.stringify(horas),
        horas.length ? es.cuerpo : '',
        horas.length ? en.cuerpo : '',
      )
      .run();
    if (!ap.meta.changes) continue;
    hechos++;
    // Sin horas malas no hay a quién molestar: el día queda anotado y listo.
    if (!env || !horas.length) continue;
    for (const g of await gerentesDe(db, z.id))
      await notificar(env, db, { id: g, app: 'repartidor' }, (i) => ({
        ...textoResumen(i === 'en' ? 'en' : 'es', z.nombre, horas),
        datos: { tipo: 'oferta_resumen' },
      })).catch((e: unknown) => console.error('agente de oferta: resumen al Gerente', String(e)));
  }
  return hechos;
}

/** La fecha local de la ciudad, «AAAA-MM-DD». */
export function fechaDeCiudad(zonaHoraria: string, ahora = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zonaHoraria }).format(ahora);
  } catch {
    return ahora.toISOString().slice(0, 10);
  }
}

// ───────────────────────────── Lo que ven el panel y el Gerente ─────────────────────────────

/** Al conectarse: el último aviso de los últimos 90 minutos cuenta como respondido. */
export async function anotarConexionPorAgente(db: D1Database, conductorId: string) {
  await db
    .prepare(
      `UPDATE agente_oferta_avisos SET conectado_en = datetime('now')
        WHERE conductor_id = ?1 AND conectado_en IS NULL AND creado_en > datetime('now', ?2)`,
    )
    .bind(conductorId, `-${MINUTOS_CUENTA_CONEXION_AGENTE} minutes`)
    .run();
}

/** Lo que ve el equipo en Configuración: avisos y cuántos se conectaron (hoy y 7 días). */
export async function resumenAgente(db: D1Database) {
  const f = await db
    .prepare(
      `SELECT SUM(creado_en >= date('now')) AS hoy,
              SUM(creado_en >= date('now') AND conectado_en IS NOT NULL) AS hoy_conectados,
              COUNT(*) AS semana, SUM(conectado_en IS NOT NULL) AS semana_conectados,
              SUM(escalado_canal IN ('whatsapp', 'sms')) AS escalados
         FROM agente_oferta_avisos WHERE creado_en > datetime('now', '-7 days')`,
    )
    .first<{
      hoy: number;
      hoy_conectados: number;
      semana: number;
      semana_conectados: number;
      escalados: number;
    }>();
  const n = (x: unknown) => Number(x ?? 0);
  return {
    hoy: n(f?.hoy),
    hoyConectados: n(f?.hoy_conectados),
    semana: n(f?.semana),
    semanaConectados: n(f?.semana_conectados),
    escalados: n(f?.escalados),
  };
}

/** Lo que ve el Gerente de su ciudad: los viajes esperando ahora y el último resumen. Solo lee. */
export async function ofertaDeZona(db: D1Database, zonaId: string) {
  const a = await leerAjustesAgente(db);
  const [{ results: esperando }, resumen, avisos] = await Promise.all([
    db
      .prepare(
        `SELECT o.servicio_id AS servicio, COUNT(*) AS viajes,
                MAX(CAST((julianday('now') - julianday(o.creado_en)) * 86400 AS INTEGER)) AS segundos
           FROM operaciones o
          WHERE o.zona_id = ? AND o.estado_general = 'buscando'
            AND o.servicio_id IN (${SERVICIOS_AGENTE.map(() => '?').join(', ')})
            AND o.creado_en > datetime('now', '-${MINUTOS_MAXIMOS_BUSCANDO} minutes')
          GROUP BY o.servicio_id`,
      )
      .bind(zonaId, ...SERVICIOS_AGENTE)
      .all<{ servicio: string; viajes: number; segundos: number }>(),
    db
      .prepare(
        'SELECT dia, horas_json, texto_es, texto_en FROM agente_oferta_resumen WHERE zona_id = ? ORDER BY dia DESC LIMIT 1',
      )
      .bind(zonaId)
      .first<{ dia: string; horas_json: string; texto_es: string; texto_en: string }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS avisos, COALESCE(SUM(conectado_en IS NOT NULL), 0) AS conectados
           FROM agente_oferta_avisos WHERE zona_id = ? AND creado_en >= datetime('now', '-1 day')`,
      )
      .bind(zonaId)
      .first<{ avisos: number; conectados: number }>(),
  ]);
  const horas = (() => {
    try {
      return resumen ? (JSON.parse(resumen.horas_json) as HoraSinOferta[]) : [];
    } catch {
      return [];
    }
  })();
  return {
    encendido: agenteEncendidoEn(a, zonaId),
    esperando: esperando.map((e) => ({
      servicio: e.servicio,
      viajes: Number(e.viajes),
      segundos: Number(e.segundos ?? 0),
    })),
    avisos24h: Number(avisos?.avisos ?? 0),
    conectados24h: Number(avisos?.conectados ?? 0),
    resumen: resumen
      ? { dia: resumen.dia, horas, textoEs: resumen.texto_es, textoEn: resumen.texto_en }
      : null,
  };
}
