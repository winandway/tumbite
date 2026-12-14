import { distanciaKm, formatearMonto } from '@tumbite/compartido';
import { KM_MAXIMO_OFERTA, MINUTOS_UBICACION_VIGENTE, sqlPuedeVolver } from './operaciones';
import { llamadoEnCurso } from './llamadoConectarse';

/**
 * C-ASISTENTE-BUSQUEDA (14 dic 2026, orden de Richard por Gerencia) — todos los países.
 *
 * Lo que pasó: en Valencia, un viaje de CARRO llevó más de seis minutos «buscando». Había veinte
 * motos conectadas y un solo carro, que lo rechazó a los 20 segundos. Después no hubo a quién
 * ofrecérselo y el pasajero se quedó esperando sin saber nada.
 *
 * Qué hace esta pieza (sin IA): mide la búsqueda (`medirBusqueda`: cuántos conductores del tipo pedido
 * están conectados y a qué distancia, cuántos rechazaron o dejaron vencer la oferta, si hay del otro
 * tipo cerca, el tiempo buscando y la hora), decide el motivo y lo que se le puede ofrecer al pasajero
 * (`decidir`: pedir el otro servicio, subir un poco la tarifa dentro del tope de la dinámica de su
 * ciudad, o «te avisamos cuando haya uno») y arma el mensaje FIJO (`mensajeFijo`). El mensaje lo
 * redacta un modelo de texto barato (`asistenteBusquedaIa.ts`); si falla o se acaba el tope del día,
 * sale este mensaje fijo con las mismas reglas: el pasajero NUNCA se queda sin aviso.
 *
 * Precio y llegada los pone SIEMPRE el servidor. Ningún cambio se hace sin el toque del pasajero:
 * aquí solo se mide, se decide y se prepara.
 */

/** Desde cuántos segundos buscando habla el asistente (antes, la pantalla de siempre). */
export const SEGUNDOS_PRIMER_AVISO = 20;
/** Cada cuánto se vuelve a medir la búsqueda (la app consulta cada 4 segundos). */
export const SEGUNDOS_ENTRE_MEDIDAS = 25;
/** Desde cuántos segundos se ofrece «te avisamos cuando haya uno» (cancela sin costo). */
export const SEGUNDOS_PARA_AVISAME = 120;
/** «Subir un poco la tarifa»: puntos básicos que se suman a la dinámica (10 000 = precio normal). */
export const PB_SUBIDA = 1500;
/** Velocidad para la llegada aproximada del conductor en ciudad (minutos por km). */
const MINUTOS_POR_KM = 2.4;

export type Motivo =
  'ofreciendo' | 'buscando' | 'sin_conectados' | 'todos_rechazaron' | 'todos_ocupados';

export const ACCIONES_ASISTENTE = [
  'cambiar_servicio',
  'subir_tarifa',
  'avisame',
  'seguir_esperando',
] as const;
export type Accion = (typeof ACCIONES_ASISTENTE)[number];

/** Lo que se midió de la búsqueda, sin IA. */
export type Medida = {
  servicio: string;
  segundos: number;
  hora: number;
  /** Conductores del servicio conectados con ubicación vigente a no más del radio del despacho. */
  conectados: number;
  /** De ellos, los libres (sin otro viaje ni otra oferta abierta). */
  libres: number;
  /** De los libres, los que todavía pueden recibir ESTE viaje (no lo rechazaron hace poco). */
  puedenRecibir: number;
  kmCercano: number | null;
  ofrecidos: number;
  rechazaron: number;
  ignoraron: number;
  /** La oferta abierta ahora (km del conductor a la recogida). */
  ofertaAbierta: { km: number | null } | null;
  /** El otro servicio (Moto ↔ Carro), si hay alguno libre cerca. */
  otro: { servicio: 'moto' | 'carro'; libres: number; kmCercano: number } | null;
  /** C-LLAMADO-AUTOMATICO: el llamado automático de conductores está en curso en su ciudad. */
  llamando?: boolean;
};

export type Decision = {
  motivo: Motivo;
  /** Las acciones que el servidor permite (en orden). La IA solo puede elegir entre estas. */
  acciones: Accion[];
  /** Llave de la situación: si no cambia, no se vuelve a redactar el mensaje. */
  clave: string;
};

const OTRO = new Map<string, 'moto' | 'carro'>([
  ['moto', 'carro'],
  ['carro', 'moto'],
]);

/** El otro servicio que se le puede sugerir al pasajero (Moto ↔ Carro), o null. */
export const otroServicio = (servicio: string) => OTRO.get(servicio) ?? null;

/** Minutos que tarda en llegar un conductor a esta distancia (al menos 2). */
export function minutosLlegada(km: number): number {
  return Math.max(2, Math.round(km * MINUTOS_POR_KM + 1));
}

/** La hora local (0 a 23) en una zona horaria. */
export function horaLocal(zonaHoraria: string, ahora = new Date()): number {
  try {
    const h = new Intl.DateTimeFormat('en-US', {
      timeZone: zonaHoraria,
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(ahora);
    return Number(h) % 24;
  } catch {
    return ahora.getUTCHours();
  }
}

type FilaConductor = {
  conductor_id: string;
  servicio_id: string;
  lat: number;
  lng: number;
  ocupado: number;
  con_oferta: number;
  /** -1: nunca tuvo este viaje; 0: lo tuvo y todavía no puede volver; 1: puede volver a recibirlo. */
  vuelve: number;
};

/** El viaje que busca: lo que la medida necesita. Null si ya no busca. */
export type ViajeBuscando = {
  servicio_id: string;
  zona_id: string;
  origen_lat: number;
  origen_lng: number;
  tz: string;
  segundos: number;
};

export async function viajeBuscando(
  db: D1Database,
  operacionId: string,
): Promise<ViajeBuscando | null> {
  return db
    .prepare(
      `SELECT o.servicio_id, o.zona_id, v.origen_lat, v.origen_lng, COALESCE(z.zona_horaria, 'America/Caracas') AS tz,
              CAST((julianday('now') - julianday(COALESCE((SELECT MAX(e.creado_en) FROM eventos_operacion e
                     WHERE e.operacion_id = o.id AND e.estado_nuevo = 'buscando'), o.creado_en))) * 86400 AS INTEGER) AS segundos
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN zonas z ON z.id = o.zona_id
        WHERE o.id = ? AND o.estado_general = 'buscando'`,
    )
    .bind(operacionId)
    .first<ViajeBuscando>();
}

/**
 * Mide la búsqueda de un viaje. Solo lee (tres lecturas, por índice). Null si el viaje ya no busca.
 */
export async function medirBusqueda(db: D1Database, operacionId: string): Promise<Medida | null> {
  const op = await viajeBuscando(db, operacionId);
  if (!op) return null;
  const otro = otroServicio(op.servicio_id);
  const servicios = otro ? [op.servicio_id, otro] : [op.servicio_id];
  const { results } = await db
    .prepare(
      `SELECT e.conductor_id, e.servicio_id, e.lat, e.lng,
              EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = e.conductor_id) AS ocupado,
              (EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = e.conductor_id AND o.estado = 'ofrecida'
                        AND o.operacion_id <> ?1)
                OR EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = e.conductor_id AND f.estado = 'ofrecida')) AS con_oferta,
              COALESCE((SELECT CASE WHEN ${sqlPuedeVolver('w')} THEN 1 ELSE 0 END
                          FROM ofertas_operacion w WHERE w.operacion_id = ?1 AND w.conductor_id = e.conductor_id), -1) AS vuelve
         FROM conductores_elegibles e
        WHERE e.zona_id = ?2 AND e.servicio_id IN (${servicios.map((_, i) => `?${i + 4}`).join(', ')})
          AND e.lat IS NOT NULL AND e.ubicacion_en > datetime('now', ?3)
        LIMIT 400`,
    )
    .bind(operacionId, op.zona_id, `-${MINUTOS_UBICACION_VIGENTE} minutes`, ...servicios)
    .all<FilaConductor>();
  const recogida = { lat: Number(op.origen_lat), lng: Number(op.origen_lng) };
  const cerca = results
    .map((r) => ({ ...r, km: distanciaKm({ lat: Number(r.lat), lng: Number(r.lng) }, recogida) }))
    .filter((r) => r.km <= KM_MAXIMO_OFERTA);
  // Un conductor puede salir una vez por servicio (y por vehículo): cuenta una sola vez en cada uno.
  const unico = <T extends { conductor_id: string }>(xs: T[]) => [
    ...new Map(xs.map((x) => [x.conductor_id, x])).values(),
  ];
  const mios = unico(cerca.filter((r) => r.servicio_id === op.servicio_id));
  const libres = mios.filter((r) => r.ocupado !== 1 && r.con_oferta !== 1);
  const otros = otro
    ? unico(cerca.filter((r) => r.servicio_id === otro && r.ocupado !== 1 && r.con_oferta !== 1))
    : [];
  const ofertas = await db
    .prepare(
      "SELECT estado, km, expira_en > datetime('now') AS viva FROM ofertas_operacion WHERE operacion_id = ?",
    )
    .bind(operacionId)
    .all<{ estado: string; km: number | null; viva: number }>();
  const abierta = ofertas.results.find((o) => o.estado === 'ofrecida' && o.viva === 1);
  return {
    servicio: op.servicio_id,
    segundos: Math.max(0, Number(op.segundos)),
    hora: horaLocal(op.tz),
    conectados: mios.length,
    libres: libres.length,
    puedenRecibir: libres.filter((r) => r.vuelve !== 0).length,
    kmCercano: mios.length ? Math.min(...mios.map((r) => r.km)) : null,
    ofrecidos: ofertas.results.length,
    rechazaron: ofertas.results.filter((o) => o.estado === 'rechazada').length,
    ignoraron: ofertas.results.filter(
      (o) => o.estado === 'vencida' || (o.estado === 'ofrecida' && o.viva !== 1),
    ).length,
    ofertaAbierta: abierta ? { km: abierta.km == null ? null : Number(abierta.km) } : null,
    otro:
      otro && otros.length
        ? { servicio: otro, libres: otros.length, kmCercano: Math.min(...otros.map((r) => r.km)) }
        : null,
    llamando: await llamadoEnCurso(db, op.zona_id, op.servicio_id).catch((e: unknown) => {
      console.error('asistente: llamado en curso', String(e));
      return false;
    }),
  };
}

/** El motivo de la búsqueda, sin IA. Es el mismo que ve el Gerente de Zona en su panel. */
export function motivoDe(m: Medida): Motivo {
  if (m.ofertaAbierta) return 'ofreciendo';
  if (m.conectados === 0) return 'sin_conectados';
  if (m.libres === 0) return 'todos_ocupados';
  if (m.puedenRecibir === 0) return 'todos_rechazaron';
  return 'buscando';
}

/**
 * Qué se le puede ofrecer al pasajero, sin IA. `subidaPosible`: la tarifa del viaje todavía puede
 * subir (la dinámica por debajo de su tope y el viaje no viene ya de una subida).
 */
export function decidir(m: Medida, p: { subidaPosible: boolean }): Decision {
  const motivo = motivoDe(m);
  const acciones: Accion[] = [];
  const problema =
    motivo === 'sin_conectados' || motivo === 'todos_rechazaron' || motivo === 'todos_ocupados';
  if (problema && m.segundos >= SEGUNDOS_PRIMER_AVISO) {
    if (m.otro) acciones.push('cambiar_servicio');
    // Subir la tarifa sirve cuando hay a quién convencer: los que dijeron que no o los que están
    // terminando otro viaje. Sin nadie conectado, no se le pide más dinero al pasajero.
    if (p.subidaPosible && motivo !== 'sin_conectados') acciones.push('subir_tarifa');
    if (m.segundos >= SEGUNDOS_PARA_AVISAME && otroServicio(m.servicio)) acciones.push('avisame');
    if (acciones.length) acciones.push('seguir_esperando');
  }
  // La llave cambia solo cuando cambia lo que se diría: el motivo, las acciones y el tramo de tiempo.
  const tramo = m.segundos < SEGUNDOS_PARA_AVISAME ? 'antes' : 'despues';
  const clave = [
    motivo,
    acciones.join('+'),
    tramo,
    m.conectados === 1 ? 'uno' : 'varios',
    m.llamando ? 'llamando' : '',
  ].join('|');
  return { motivo, acciones, clave };
}

/** Lo que el servidor prepara para cada acción (precio y llegada SIEMPRE del servidor). */
export type Alternativa = {
  accion: 'cambiar_servicio' | 'subir_tarifa';
  servicio: string;
  cotizacionId: string;
  total: number;
  moneda: string;
  /** Llegada aproximada (solo para cambiar de servicio). */
  minutos: number | null;
  venceEn: string;
};

const NOMBRE = {
  es: { moto: 'moto', carro: 'carro', motos: 'motos', carros: 'carros' },
  en: { moto: 'motorcycle', carro: 'car', motos: 'motorcycles', carros: 'cars' },
} as const;

/** El nombre del servicio para el pasajero (singular o plural). */
export function nombreServicio(servicio: string, idioma: 'es' | 'en', plural = false): string {
  const n = idioma === 'en' ? NOMBRE.en : NOMBRE.es;
  if (servicio === 'carro') return plural ? n.carros : n.carro;
  if (servicio === 'moto') return plural ? n.motos : n.moto;
  if (idioma === 'en') return plural ? 'drivers' : 'driver';
  return plural ? 'conductores' : 'conductor';
}

/** «una moto», «un carro» / «a motorcycle», «a car». */
export function conArticulo(servicio: string, idioma: 'es' | 'en'): string {
  const n = nombreServicio(servicio, idioma);
  if (idioma === 'en') return `a ${n}`;
  return servicio === 'moto' ? `una ${n}` : `un ${n}`;
}

/** Los datos que van en el mensaje (los números los pone el servidor, nunca la IA). */
export type Rellenos = {
  servicio: string;
  /** El servicio pedido, en singular («carro»). */
  uno: string;
  /** El otro servicio con su artículo («una moto», «un carro»). */
  unOtro: string;
  otro: string;
  precio: string;
  minutos: string;
  precioSubido: string;
};

export function rellenos(m: Medida, alternativas: Alternativa[], idioma: 'es' | 'en'): Rellenos {
  const cambio = alternativas.find((a) => a.accion === 'cambiar_servicio');
  const subida = alternativas.find((a) => a.accion === 'subir_tarifa');
  return {
    servicio: nombreServicio(m.servicio, idioma, true),
    uno: nombreServicio(m.servicio, idioma),
    unOtro: m.otro ? conArticulo(m.otro.servicio, idioma) : '',
    otro: m.otro ? nombreServicio(m.otro.servicio, idioma) : '',
    precio: cambio ? formatearMonto(cambio.total, cambio.moneda, idioma) : '',
    minutos: cambio?.minutos != null ? String(cambio.minutos) : '',
    precioSubido: subida ? formatearMonto(subida.total, subida.moneda, idioma) : '',
  };
}

export const MARCAS = [
  'servicio',
  'uno',
  'unOtro',
  'otro',
  'precio',
  'minutos',
  'precioSubido',
] as const;

/** Pone los datos del servidor en un texto con marcas {servicio}, {otro}, {precio}, {minutos}, {precioSubido}. */
export function ponerRellenos(texto: string, r: Rellenos): string {
  const valores = new Map<string, string>(Object.entries(r));
  return texto.replace(
    /\{(servicio|uno|unOtro|otro|precio|minutos|precioSubido)\}/g,
    (_, k: string) => valores.get(k) ?? '',
  );
}

/**
 * El mensaje FIJO (sin IA), con marcas. Sale siempre que la IA no está, falla o se acabó su tope, y
 * es la base que la IA reescribe. Corto y amable, como Camila.
 */
export function mensajeFijo(
  d: Decision,
  m: Medida,
  idioma: 'es' | 'en',
  conAlternativa: { cambio: boolean; subida: boolean },
): string {
  const es = idioma === 'es';
  const partes: string[] = [];
  if (d.motivo === 'ofreciendo')
    partes.push(
      es
        ? 'Le ofrecimos tu viaje a un conductor cercano. Esperamos su respuesta.'
        : 'We offered your trip to a nearby driver. Waiting for their answer.',
    );
  else if (d.motivo === 'buscando')
    partes.push(
      es ? 'Seguimos buscando un conductor para ti.' : 'We’re still looking for a driver for you.',
    );
  else if (d.motivo === 'sin_conectados')
    partes.push(
      m.llamando
        ? es
          ? 'No hay {servicio} conectados cerca ahora. Estamos llamando a conductores cerca de ti para que se conecten.'
          : 'There are no {servicio} online nearby right now. We’re calling drivers near you to go online.'
        : es
          ? 'No hay {servicio} conectados cerca ahora. Ya les avisamos a los que están cerca para que se conecten.'
          : 'There are no {servicio} online nearby right now. We already let the ones nearby know.',
    );
  else if (d.motivo === 'todos_ocupados')
    partes.push(
      es
        ? 'Los {servicio} cercanos están terminando otros viajes.'
        : 'The nearby {servicio} are finishing other trips.',
    );
  else if (m.conectados === 1)
    partes.push(
      es
        ? 'No hay {servicio} libres cerca ahora y el único disponible no pudo tomar tu viaje.'
        : 'There are no {servicio} free nearby right now, and the only one available couldn’t take your trip.',
    );
  else
    partes.push(
      es
        ? 'Los {servicio} cercanos no pudieron tomar tu viaje.'
        : 'The nearby {servicio} couldn’t take your trip.',
    );
  // C-LLAMADO-AUTOMATICO: con el llamado en curso, el pasajero sabe que estamos trayendo conductores.
  if (m.llamando && (d.motivo === 'todos_ocupados' || d.motivo === 'todos_rechazaron'))
    partes.push(
      es ? 'Estamos llamando a conductores cerca de ti.' : 'We’re calling drivers near you.',
    );
  if (conAlternativa.cambio && d.acciones.includes('cambiar_servicio'))
    partes.push(
      es
        ? 'Puedo pedirte {unOtro}: llega en unos {minutos} minutos y cuesta {precio}.'
        : 'I can request {unOtro} for you: it gets there in about {minutos} minutes for {precio}.',
    );
  else if (conAlternativa.subida && d.acciones.includes('subir_tarifa'))
    partes.push(
      es
        ? 'Si subes un poco la tarifa, a {precioSubido}, es más fácil que alguien lo tome.'
        : 'If you raise the fare a little, to {precioSubido}, it’s easier for someone to take it.',
    );
  else if (d.acciones.includes('avisame'))
    partes.push(
      es
        ? 'Si prefieres, cancelamos sin costo y te avisamos apenas haya uno cerca.'
        : 'If you prefer, we cancel at no cost and let you know as soon as one is nearby.',
    );
  return partes.join(' ');
}

/** El texto de cada botón (lo pone el servidor; la IA no escribe botones). */
export function textoAccion(a: Accion, r: Rellenos, idioma: 'es' | 'en'): string {
  const es = idioma === 'es';
  if (a === 'cambiar_servicio') return es ? `Pedir ${r.otro}` : `Request a ${r.otro}`;
  if (a === 'subir_tarifa') return es ? `Subir a ${r.precioSubido}` : `Raise to ${r.precioSubido}`;
  if (a === 'avisame') return es ? 'Avísame cuando haya uno' : 'Let me know when one is nearby';
  return es ? `Seguir esperando un ${r.uno}` : `Keep waiting for a ${r.uno}`;
}
