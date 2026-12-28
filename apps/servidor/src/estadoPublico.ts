/* eslint-disable security/detect-object-injection -- las claves son componentes, niveles, gravedades y estados de las listas cerradas de la página de estado (validadas con zod en el servidor) */
import { baseReal } from './agrupador';
import {
  COMPONENTES_ESTADO,
  DIAS_HISTORIAL_ESTADO,
  MINUTOS_ENTRE_MEDICIONES,
  MS_MEDICION_VIGENTE,
  NIVEL_DE_GRAVEDAD,
  NOMBRES_COMPONENTES,
  NOMBRES_ESTADO_INCIDENTE,
  NOMBRES_NIVEL,
  MINUTOS_PARA_DISPONIBILIDAD,
  COMPONENTES_CENTRALES,
  nivelDelDia,
  type ActualizacionPublica,
  type ComponenteEstado,
  type DiaEstado,
  type EstadoIncidente,
  type EstadoPublico,
  type GravedadIncidente,
  type IncidentePublico,
  type NivelEstado,
  esEstadoCerrado,
  peorNivel,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { VERSION_SERVIDOR } from './version';

/**
 * C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia, tras la saturación de la base de 21:27 a 21:42
 * UTC) — todos los países. La página pública de estado: https://divoox.com/status y /es/estado.
 *
 * Dos fuentes, como Atlassian Statuspage [DOC] y status.cloudflare.com [OBS]:
 * 1. Los incidentes y mantenimientos que escribe el equipo (pantalla «Estado público» del superadmin)
 *    y los que abre solo el sistema (una publicación de la plataforma, o una ráfaga de errores).
 * 2. La detección automática: ráfagas de errores del servidor en los últimos cinco minutos, por
 *    componente, y la base ocupada. Si ni siquiera se puede leer, se dice «rendimiento degradado».
 *
 * Mirar no escribe (presupuesto de escrituras): GET /datos/estado-publico lee tres consultas como
 * mucho cada 45 segundos por servidor (caché compartida en memoria). Abrir y cerrar lo
 * automático lo hace el reloj, una vez por minuto, y solo escribe cuando algo cambia.
 *
 * Nada interno sale de aquí: ni rutas, ni mensajes de error, ni nombres de tablas o proveedores, ni
 * quién escribió. La respuesta pública se arma campo por campo (`aPublico`).
 */

/** Errores en cinco minutos de un componente para pintarlo amarillo o rojo. */
export const UMBRAL_COMPONENTE = { degradado: 25, caida: 100 } as const;
/** Errores de base ocupada en cinco minutos que arrastran a TODO a amarillo o rojo. */
export const UMBRAL_SATURACION = { degradado: 15, caida: 60 } as const;
/** C-ESTADO-MEDIDO (Richard, 16 dic): «si algo está saturado, está saturado»: uno solo pinta la base. */
export const UMBRAL_BASE_DEGRADADA = 1;
/** Minutos sin errores para pasar un incidente automático a «Vigilando» y luego a «Resuelto». */
export const MINUTOS_PARA_VIGILAR = 10;
export const MINUTOS_PARA_RESOLVER = 15;
/** Cuánto vive el estado en memoria del servidor. El navegador guarda el JSON 30 segundos. */
export const CACHE_ESTADO_MS = 45_000;
/** Un mantenimiento de publicación dura como mucho esto si nadie lo cierra. */
export const MINUTOS_MANTENIMIENTO_PUBLICACION = 15;
/** Una publicación que terminó en menos de esto no queda en el historial público (es rutina). */
export const MINUTOS_PUBLICACION_EN_HISTORIAL = 10;
/**
 * C-PAGINA-ESTADO-MINUTOS (16 dic 2026, Gerencia): la vuelta de la página de estado no corre en los
 * minutos 20, 30 ni 40 de cada hora (UTC): ahí van las tareas pesadas del reloj de C-BASE-SATURADA.
 */
export const MINUTOS_SIN_ESTADO_PUBLICO: readonly number[] = [20, 30, 40];
export const estadoPublicoToca = (ahora: Date = new Date()) =>
  !MINUTOS_SIN_ESTADO_PUBLICO.includes(ahora.getUTCMinutes());

export const SATURACION =
  /overloaded|too many requests|database is locked|D1_ERROR|storage operation exceeded|Network connection lost|exceeded its CPU/i;

/** A qué componente público pertenece una ruta del servidor (solo para contar; nunca se publica). */
export function componenteDeRuta(ruta: string): ComponenteEstado {
  const r = ruta.toLowerCase();
  if (/stripe|pago|cobro|recarga|saldo|billetera|retiro|reembolso|propina/.test(r)) return 'pagos';
  if (/^\/datos\/(v1\/)?flex\b/.test(r) || r.includes('/flex/')) return 'flex';
  if (/ubicacion|seguimiento|\/track\b/.test(r)) return 'gps';
  if (/oferta|asignaci|despacho/.test(r)) return 'despacho';
  if (/^\/datos\/(repartidor|conductor|driver)\b/.test(r)) return 'driver';
  if (/^\/datos\/(mi-restaurante|restaurante|comercio|merchant)\b/.test(r)) return 'restaurantes';
  if (/^\/datos\/(avisos|avisos-web|whatsapp|notificaciones|campana)\b/.test(r))
    return 'notificaciones';
  if (
    /^\/datos\/(pedidos|viajes|cliente|catalogo|restaurantes|tiendas|lugares|carrito|servicios|envios|direcciones|publico\/viaje)\b/.test(
      r,
    )
  )
    return 'clientes';
  return 'web';
}

export type Deteccion = {
  /** Nivel de cada componente por los errores de la ventana. */
  niveles: Record<ComponenteEstado, NivelEstado>;
  /** El primer error de la ventana (para «desde» cuando no hay incidente abierto). */
  desde: string | null;
  /** No se pudo leer la base: se dice «degradado» en todo, sin inventar que funciona. */
  sinDatos: boolean;
  /** Solo para el superadmin: cuántos errores por componente (`base` = base ocupada). */
  cuentas: Record<ComponenteEstado, number>;
};

const nivelesEn = (n: NivelEstado) =>
  Object.fromEntries(COMPONENTES_ESTADO.map((c) => [c, n])) as Record<
    ComponenteEstado,
    NivelEstado
  >;

/** Lee los errores de los últimos `minutos` y dice el nivel de cada componente. Una consulta. */
export async function detectar(db: D1Database, minutos = 5): Promise<Deteccion> {
  const cuentas = Object.fromEntries(COMPONENTES_ESTADO.map((c) => [c, 0])) as Record<
    ComponenteEstado,
    number
  >;
  let filas: { ruta: string; mensaje: string; creado_en: string }[];
  try {
    filas = (
      await db
        .prepare(
          `SELECT ruta, mensaje, creado_en FROM errores_servidor
           WHERE creado_en > datetime('now', ?) ORDER BY creado_en LIMIT 1000`,
        )
        .bind(`-${Math.max(1, Math.round(minutos))} minutes`)
        .all<{ ruta: string; mensaje: string; creado_en: string }>()
    ).results;
  } catch (e) {
    console.error('estado público: no se pudo leer la detección', e);
    return { niveles: nivelesEn('degradado'), desde: null, sinDatos: true, cuentas };
  }
  for (const f of filas) {
    if (SATURACION.test(f.mensaje)) cuentas.base++;
    else cuentas[componenteDeRuta(f.ruta)]++;
  }
  // La base ocupada arrastra a todos (todo depende de ella) desde su umbral de saturación.
  const global: NivelEstado =
    cuentas.base >= UMBRAL_SATURACION.caida
      ? 'caida'
      : cuentas.base >= UMBRAL_SATURACION.degradado
        ? 'degradado'
        : 'operativo';
  const niveles = nivelesEn('operativo');
  for (const c of COMPONENTES_ESTADO) {
    if (c === 'base') continue;
    const propio: NivelEstado =
      cuentas[c] >= UMBRAL_COMPONENTE.caida
        ? 'caida'
        : cuentas[c] >= UMBRAL_COMPONENTE.degradado
          ? 'degradado'
          : 'operativo';
    niveles[c] = peorNivel(propio, global);
  }
  // C-ESTADO-MEDIDO: un solo error de base ocupada en la ventana ya es «degradado» en la base.
  niveles.base =
    cuentas.base >= UMBRAL_SATURACION.caida
      ? 'caida'
      : cuentas.base >= UMBRAL_BASE_DEGRADADA
        ? 'degradado'
        : 'operativo';
  const algo = COMPONENTES_ESTADO.some((c) => niveles[c] !== 'operativo');
  return {
    niveles,
    desde: algo && filas[0] ? aIso(filas[0].creado_en) : null,
    sinDatos: false,
    cuentas,
  };
}

// ─────────────────────────────── C-ESTADO-MEDIDO: cada servicio sale de una medición real

/**
 * C-ESTADO-MEDIDO (16 dic 2026, Richard por Gerencia: «no puede decir que todo está bien cuando todo
 * no está bien… si algo está saturado, está saturado»). Cada servicio sale de una medición con su
 * umbral escrito (docs/CENTRO-TRANSPARENCIA-MATRIZ.md). Las lecturas van por índice parcial o por la
 * cola de identificadores (los últimos N registros): ninguna recorre una tabla entera.
 */
export const UMBRALES_MEDICION = {
  /** Ofertas de los últimos 15 minutos vencidas sin respuesta (comida y viajes). */
  despacho: { minimo: 10, degradado: 0.4, caida: 0.8 },
  /** Ofertas que siguen «ofrecidas» 3 minutos después de vencer: el despacho no las cierra. */
  despachoAtascadas: 5,
  /** Conductores conectados (últimas 2 horas) sin ubicación hace más de 5 minutos. */
  gps: { minimo: 5, degradado: 0.5, caida: 0.85 },
  /** Mensajes de texto de los últimos 15 minutos que no salieron. */
  sms: { minimo: 5, degradado: 0.3 },
  /** Avisos de oferta que no llegaron a salir al celular (de las mismas ofertas). */
  avisosOferta: { minimo: 10, degradado: 0.3 },
  /** Avisos del procesador de pagos atascados «procesando» más de 5 minutos. */
  pagosAtascados: { degradado: 1, caida: 5 },
  /** Entregas a los sistemas de las empresas Flex atrasadas más de 10 minutos. */
  flexAtrasadas: 20,
  /** Una sonda externa que tarda más que esto cuenta como lenta. */
  sondaLentaMs: 5000,
  /** La lectura de la medición que tarda más que esto pinta la base en amarillo. */
  lecturaLentaMs: 2000,
} as const;

/** Lo que miden las sondas externas (el reloj de producción, desde fuera). */
export type Sonda = { nombre: string; http: number; ms: number };
let sondasRecibidas: { en: number; sondas: Sonda[] } | null = null;

/**
 * El reloj externo manda sus sondas con la vuelta (cabecera `x-sondas`, JSON). Solo se aceptan
 * nombres y números cortos: nada que el público vaya a leer sale de aquí.
 */
export function recibirSondas(cabecera: string | undefined, ahora = Date.now()): number {
  if (!cabecera) return 0;
  try {
    const v = JSON.parse(cabecera) as unknown;
    if (!Array.isArray(v)) return 0;
    const sondas = v
      .slice(0, 6)
      .filter(
        (x): x is Sonda =>
          !!x &&
          typeof (x as Sonda).nombre === 'string' &&
          /^[a-z_]{1,20}$/.test((x as Sonda).nombre) &&
          Number.isFinite((x as Sonda).http) &&
          Number.isFinite((x as Sonda).ms),
      )
      .map((x) => ({ nombre: x.nombre, http: Math.trunc(x.http), ms: Math.trunc(x.ms) }));
    sondasRecibidas = sondas.length ? { en: ahora, sondas } : null;
    return sondas.length;
  } catch {
    return 0;
  }
}
/** Solo pruebas. */
export const olvidarSondas = () => {
  sondasRecibidas = null;
};

export type Medicion = {
  en: string;
  /** Desde cuándo dura el problema de ahora (la primera medición no verde seguida). */
  desde?: string | null;
  niveles: Record<ComponenteEstado, NivelEstado>;
  /** Solo para el superadmin: qué se midió, en números (nunca sale al público). */
  detalle: Record<ComponenteEstado, string>;
  /**
   * C-ESTADO-AVISA-EQUIPO: el nivel del que ya se avisó al equipo (amarillo o rojo), o null. Viaja
   * dentro de la medición guardada: comparar no escribe ninguna fila más.
   */
  aviso?: 'degradado' | 'caida' | null;
  /**
   * C-ESTADO-RAFAGA-CORTA: los servicios en «interrupción» en esta medición Y en la anterior. Una
   * ráfaga de segundos que no se repite no es una caída: en público sale como «lentitud».
   */
  confirmada?: ComponenteEstado[];
};

/**
 * C-ESTADO-RAFAGA-CORTA (16 dic 2026, Richard por Gerencia): lo que ve el público de una medición.
 * «Interrupción» solo si se repitió en dos mediciones seguidas (diez minutos); una sola es «lentitud».
 * El equipo sí se entera de la primera (C-ESTADO-AVISA-EQUIPO usa los niveles sin tocar).
 */
export function nivelesPublicos(m: Medicion): Medicion['niveles'] {
  const firmes = new Set(m.confirmada ?? []);
  const n = { ...m.niveles };
  for (const c of COMPONENTES_ESTADO) if (n[c] === 'caida' && !firmes.has(c)) n[c] = 'degradado';
  return n;
}

const proporcion = (parte: number, total: number) => (total > 0 ? parte / total : 0);
const nivelPorProporcion = (
  parte: number,
  total: number,
  u: { minimo: number; degradado: number; caida?: number },
): NivelEstado => {
  if (total < u.minimo) return 'operativo';
  const p = proporcion(parte, total);
  if (u.caida !== undefined && p >= u.caida) return 'caida';
  return p >= u.degradado ? 'degradado' : 'operativo';
};
const pct = (parte: number, total: number) => `${Math.round(proporcion(parte, total) * 100)} %`;

type Lecturas = {
  ofertas: { total: number; vencidas: number };
  viajes: { total: number; vencidas: number; avisos: number; sinAviso: number };
  atascadas: number;
  gps: { total: number; viejos: number };
  sms: { total: number; fallidos: number };
  pagos: number;
  flex: number;
};

/** Las siete lecturas de la medición, en un solo viaje a la base. */
async function leerSenales(db: D1Database): Promise<Lecturas> {
  const n = (x: unknown) => Number(x ?? 0) || 0;
  const r = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(estado = 'vencida'), 0) AS vencidas FROM ofertas
        WHERE rowid > (SELECT COALESCE(MAX(rowid), 0) - 500 FROM ofertas)
          AND estado IN ('aceptada', 'rechazada', 'vencida') AND creada_en > datetime('now', '-15 minutes')`,
    ),
    db.prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN aceptadas = 0 AND vencidas > 0 THEN 1 ELSE 0 END), 0) AS vencidas,
              COALESCE(SUM(avisos), 0) AS avisos, COALESCE(SUM(sin_aviso), 0) AS sin_aviso
         FROM (SELECT operacion_id, COALESCE(SUM(estado = 'aceptada'), 0) AS aceptadas,
                      COALESCE(SUM(estado = 'vencida'), 0) AS vencidas,
                      COALESCE(SUM(aviso_estado IS NOT NULL), 0) AS avisos,
                      COALESCE(SUM(aviso_estado = 'no_enviado'), 0) AS sin_aviso
                 FROM ofertas_operacion
                WHERE rowid > (SELECT COALESCE(MAX(rowid), 0) - 500 FROM ofertas_operacion)
                  AND estado IN ('aceptada', 'rechazada', 'vencida') AND creada_en > datetime('now', '-15 minutes')
                GROUP BY operacion_id)`,
    ),
    db.prepare(
      `SELECT COUNT(*) AS n FROM ofertas_operacion
        WHERE estado = 'ofrecida' AND expira_en < datetime('now', '-3 minutes')`,
    ),
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(ubicacion_en <= datetime('now', '-5 minutes')), 0) AS viejos
         FROM repartidores
        WHERE conectado = 1 AND ubicacion_en IS NOT NULL AND ubicacion_en > datetime('now', '-120 minutes')`,
    ),
    db.prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(estado != 'enviado'), 0) AS fallidos FROM sms_enviados
        WHERE creado_en > datetime('now', '-15 minutes') AND estado != 'omitido'`,
    ),
    db.prepare(
      `SELECT COUNT(*) AS n FROM avisos_stripe
        WHERE rowid > (SELECT COALESCE(MAX(rowid), 0) - 300 FROM avisos_stripe)
          AND estado = 'procesando' AND recibido_en < datetime('now', '-5 minutes')`,
    ),
    db.prepare(
      `SELECT COUNT(*) AS n FROM flex_webhook_entregas
        WHERE estado IN ('pendiente', 'enviando') AND proximo_en < datetime('now', '-10 minutes')`,
    ),
  ]);
  const f = (i: number) => (r[i]?.results?.[0] ?? {}) as Record<string, unknown>;
  return {
    ofertas: { total: n(f(0).total), vencidas: n(f(0).vencidas) },
    viajes: {
      total: n(f(1).total),
      vencidas: n(f(1).vencidas),
      avisos: n(f(1).avisos),
      sinAviso: n(f(1).sin_aviso),
    },
    atascadas: n(f(2).n),
    gps: { total: n(f(3).total), viejos: n(f(3).viejos) },
    sms: { total: n(f(4).total), fallidos: n(f(4).fallidos) },
    pagos: n(f(5).n),
    flex: n(f(6).n),
  };
}

/**
 * La medición de este minuto: errores por servicio y base ocupada (`detectar`), las siete señales
 * propias y las sondas externas si llegaron hace menos de 90 segundos. Si la base no responde, todo
 * queda en «degradado» con la base en «interrupción»: nunca en verde.
 */
export async function medir(db: D1Database, ahora = Date.now()): Promise<Medicion> {
  const t0 = Date.now();
  const det = await detectar(db);
  const niveles = { ...det.niveles };
  const detalle = Object.fromEntries(
    COMPONENTES_ESTADO.map((c) => [c, `${det.cuentas[c]} errores en 5 min`]),
  ) as Record<ComponenteEstado, string>;
  if (det.sinDatos) {
    niveles.base = 'caida';
    detalle.base = 'la base no respondió a la medición';
    return { en: new Date(ahora).toISOString(), niveles, detalle };
  }
  let l: Lecturas | null = null;
  try {
    l = await leerSenales(db);
  } catch (e) {
    console.error('estado público: no se pudieron leer las señales', e);
  }
  const ms = Date.now() - t0;
  const sube = (c: ComponenteEstado, n: NivelEstado, texto: string) => {
    niveles[c] = peorNivel(niveles[c], n);
    detalle[c] += ` · ${texto}`;
  };
  if (ms > UMBRALES_MEDICION.lecturaLentaMs) sube('base', 'degradado', `medición lenta (${ms} ms)`);
  else detalle.base += ` · medición en ${ms} ms`;
  if (!l) {
    sube('base', 'degradado', 'no se pudieron leer las señales');
    for (const c of ['despacho', 'gps', 'pagos', 'flex'] as const)
      niveles[c] = peorNivel(niveles[c], 'sin_datos');
  } else {
    const U = UMBRALES_MEDICION;
    const total = l.ofertas.total + l.viajes.total;
    const vencidas = l.ofertas.vencidas + l.viajes.vencidas;
    sube(
      'despacho',
      nivelPorProporcion(vencidas, total, U.despacho),
      `${vencidas} de ${total} pedidos o viajes sin conductor en 15 min (${pct(vencidas, total)})`,
    );
    sube(
      'despacho',
      l.atascadas >= U.despachoAtascadas ? 'degradado' : 'operativo',
      `${l.atascadas} ofertas sin cerrar`,
    );
    sube(
      'gps',
      nivelPorProporcion(l.gps.viejos, l.gps.total, U.gps),
      `${l.gps.viejos} de ${l.gps.total} conectados sin ubicación hace 5 min`,
    );
    sube(
      'notificaciones',
      nivelPorProporcion(l.sms.fallidos, l.sms.total, U.sms),
      `${l.sms.fallidos} de ${l.sms.total} mensajes de texto sin salir`,
    );
    sube(
      'notificaciones',
      nivelPorProporcion(l.viajes.sinAviso, l.viajes.avisos, U.avisosOferta),
      `${l.viajes.sinAviso} de ${l.viajes.avisos} avisos de oferta sin salir`,
    );
    sube(
      'pagos',
      l.pagos >= U.pagosAtascados.caida
        ? 'caida'
        : l.pagos >= U.pagosAtascados.degradado
          ? 'degradado'
          : 'operativo',
      `${l.pagos} avisos de pago atascados`,
    );
    sube(
      'flex',
      l.flex >= U.flexAtrasadas ? 'degradado' : 'operativo',
      `${l.flex} entregas a empresas atrasadas`,
    );
  }
  // Las sondas externas (desde fuera de producción): la web y la API como las ve la gente.
  const s = sondasRecibidas && ahora - sondasRecibidas.en < 90_000 ? sondasRecibidas.sondas : null;
  if (s) {
    const malas = s.filter((x) => x.http < 200 || x.http >= 400);
    const lentas = s.filter(
      (x) => x.http >= 200 && x.http < 400 && x.ms > UMBRALES_MEDICION.sondaLentaMs,
    );
    const n: NivelEstado =
      malas.length >= 2 ? 'caida' : malas.length || lentas.length ? 'degradado' : 'operativo';
    sube(
      'web',
      n,
      `sondas externas: ${s.map((x) => `${x.nombre} ${x.http} ${x.ms} ms`).join(', ')}`,
    );
  } else detalle.web += ' · sin sondas externas en este minuto';
  return { en: new Date(ahora).toISOString(), niveles, detalle };
}

/** El día guardado: minutos medidos, degradados y caídos por servicio, y la última medición. */
type DiaGuardado = {
  m: Partial<Record<ComponenteEstado, [number, number, number]>>;
  u?: Medicion;
};

const leerDia = (json: string | null | undefined): DiaGuardado => {
  try {
    const v = JSON.parse(json ?? '{}') as DiaGuardado;
    return { m: v.m ?? {}, ...(v.u ? { u: v.u } : {}) };
  } catch {
    return { m: {} };
  }
};

/**
 * Un hueco más largo que esto entre dos mediciones guardadas no se da por medido (el mismo plazo
 * después del cual la página pasa a gris: C-ESTADO-MEDICION-10-MIN).
 */
const MINUTOS_HUECO_MEDIDO = MS_MEDICION_VIGENTE / 60_000;
const minutoDe = (iso: string) => Math.floor(Date.parse(iso) / 60_000);
const mismosNiveles = (a: Medicion, b: Medicion) =>
  COMPONENTES_ESTADO.every((c) => a.niveles[c] === b.niveles[c]);

/** Suma `n` minutos medidos con estos niveles al día (en memoria). */
function sumarMinutos(m: DiaGuardado['m'], niveles: Medicion['niveles'], n: number) {
  if (n <= 0) return;
  for (const c of COMPONENTES_ESTADO) {
    const nivel = niveles[c];
    // «Sin datos» en un servicio no cuenta como minuto medido de ese servicio.
    if (nivel === 'sin_datos') continue;
    const [med, d, k] = m[c] ?? [0, 0, 0];
    m[c] = [med + n, d + (nivel === 'degradado' ? n : 0), k + (nivel === 'caida' ? n : 0)];
  }
}

/**
 * C-ESTADO-MEDICION-10-MIN: ¿toca medir? Una sola lectura (la fila más reciente): sí si no hay
 * medición o la última tiene 10 minutos o más. Si falla la lectura, mide (mejor medir de más).
 */
export async function medicionLeToca(db: D1Database, ahora = Date.now()): Promise<boolean> {
  const fila = await db
    .prepare('SELECT datos FROM estado_dias ORDER BY fecha DESC LIMIT 1')
    .first<{ datos: string }>()
    .catch(() => null);
  const u = leerDia(fila?.datos).u;
  if (!u) return true;
  return Math.floor(ahora / 60_000) - minutoDe(u.en) >= MINUTOS_ENTRE_MEDICIONES;
}

/**
 * Guarda la medición (C-RELOJ-OCIOSO-SIN-ESCRITURAS): una escritura por medición, y se mide cada
 * 10 minutos (C-ESTADO-MEDICION-10-MIN), así que son seis por hora como mucho. Cada medición vale
 * por los minutos hasta la siguiente, como un monitor que comprueba cada pocos minutos; un hueco de
 * más de 30 minutos no se da por medido. Devuelve si escribió.
 */
export async function guardarMedicion(db: D1Database, med: Medicion): Promise<boolean> {
  return (await guardarMedicionConAviso(db, med)).escribio;
}

/**
 * C-ESTADO-AVISA-EQUIPO: lo que cambió para el equipo con esta medición. Entra en amarillo con dos
 * mediciones seguidas en amarillo; en rojo con una sola; vuelve cuando el estado general es verde.
 * Un aviso al entrar y otro al volver, nunca uno por medición.
 */
export type TransicionEstado = {
  tipo: 'entra' | 'vuelve';
  nivel: 'degradado' | 'caida';
  /** Desde cuándo dura el problema (la primera medición no verde seguida). */
  desde: string;
  en: string;
  /** Los servicios que no están en verde, con lo que se midió (solo para el equipo). */
  culpables: { componente: ComponenteEstado; nivel: NivelEstado; detalle: string }[];
};

/** El estado general de una medición: el peor de los servicios medidos (sin «sin datos»). */
export function generalDeMedicion(m: Medicion): NivelEstado {
  const medidos: NivelEstado[] = COMPONENTES_ESTADO.map((c) => m.niveles[c]).filter(
    (n) => n !== 'sin_datos',
  );
  return medidos.reduce<NivelEstado>((a, b) => peorNivel(a, b), medidos[0] ?? 'sin_datos');
}

/** Decide el aviso con la medición anterior (si es seguida) y la de ahora. Pura: no lee ni escribe. */
export function decidirAviso(
  previa: Medicion | undefined,
  seguida: boolean,
  med: Medicion,
): { aviso: 'degradado' | 'caida' | null; transicion: TransicionEstado | null } {
  const yaAvisado = previa?.aviso ?? null;
  const ahora = generalDeMedicion(med);
  const antes = previa && seguida ? generalDeMedicion(previa) : null;
  const culpables = COMPONENTES_ESTADO.filter(
    (c) => med.niveles[c] === 'degradado' || med.niveles[c] === 'caida',
  ).map((c) => ({ componente: c, nivel: med.niveles[c], detalle: med.detalle[c] ?? '' }));
  const t = (tipo: 'entra' | 'vuelve', nivel: 'degradado' | 'caida'): TransicionEstado => ({
    tipo,
    nivel,
    desde: med.desde ?? previa?.desde ?? med.en,
    en: med.en,
    culpables,
  });
  if (ahora === 'caida' && yaAvisado !== 'caida')
    return { aviso: 'caida', transicion: t('entra', 'caida') };
  if (ahora === 'degradado' && antes === 'degradado' && !yaAvisado)
    return { aviso: 'degradado', transicion: t('entra', 'degradado') };
  if (ahora === 'operativo' && yaAvisado)
    return {
      aviso: null,
      transicion: { ...t('vuelve', yaAvisado), desde: previa?.desde ?? med.en },
    };
  return { aviso: yaAvisado, transicion: null };
}

export async function guardarMedicionConAviso(
  db: D1Database,
  med: Medicion,
): Promise<{
  escribio: boolean;
  transicion: TransicionEstado | null;
  confirmada: ComponenteEstado[];
}> {
  const fecha = med.en.slice(0, 10);
  // La fila más reciente: la de hoy, o la de ayer para seguir el «desde» pasada la medianoche.
  const fila = await db
    .prepare('SELECT fecha, datos FROM estado_dias ORDER BY fecha DESC LIMIT 1')
    .first<{ fecha: string; datos: string }>();
  const previo = leerDia(fila?.datos);
  const u = previo.u;
  const hueco = u ? minutoDe(med.en) - minutoDe(u.en) : Infinity;
  const seguido = hueco >= 0 && hueco <= MINUTOS_HUECO_MEDIDO;
  // C-ESTADO-RAFAGA-CORTA: «interrupción» firme solo si ya lo era en la medición anterior (otro minuto).
  med.confirmada =
    u && seguido && hueco >= 1
      ? COMPONENTES_ESTADO.filter((c) => med.niveles[c] === 'caida' && u.niveles[c] === 'caida')
      : [];
  const confirmada = med.confirmada;
  // C-ESTADO-MEDICION-10-MIN: cada medición (una cada 10 minutos) queda guardada; dos en el mismo
  // minuto, solo si cambió algo.
  const cambio = !u || !seguido || !mismosNiveles(u, med) || hueco >= MINUTOS_ENTRE_MEDICIONES;
  if (!cambio) return { escribio: false, transicion: null, confirmada };
  const mal = (m: Medicion) => COMPONENTES_ESTADO.some((c) => m.niveles[c] !== 'operativo');
  med.desde = mal(med) ? (u && seguido && mal(u) ? (u.desde ?? u.en) : med.en) : null;
  const { aviso, transicion } = decidirAviso(u, seguido, med);
  med.aviso = aviso;
  const dia: DiaGuardado = fila?.fecha === fecha ? previo : { m: {} };
  if (u && seguido && hueco > 0) {
    // Los minutos de en medio (de hoy) con los niveles de antes, y este con los de ahora.
    const medianoche = minutoDe(`${fecha}T00:00:00Z`);
    const desdeMinuto = Math.max(minutoDe(u.en) + 1, medianoche);
    sumarMinutos(dia.m, nivelesPublicos(u), minutoDe(med.en) - desdeMinuto);
    sumarMinutos(dia.m, nivelesPublicos(med), 1);
  } else if (hueco !== 0) sumarMinutos(dia.m, nivelesPublicos(med), 1);
  dia.u = med;
  // Día nuevo: se borran los de hace más de 120 días (las barras muestran 90). Una vez al día.
  if (fila?.fecha !== fecha)
    await db.prepare("DELETE FROM estado_dias WHERE fecha < date('now', '-120 days')").run();
  await db
    .prepare(
      `INSERT INTO estado_dias (fecha, datos, actualizado_en) VALUES (?, ?, datetime('now'))
       ON CONFLICT(fecha) DO UPDATE SET datos = excluded.datos, actualizado_en = excluded.actualizado_en`,
    )
    .bind(fecha, JSON.stringify(dia))
    .run();
  return { escribio: true, transicion, confirmada };
}

/**
 * Los días medidos de los últimos 90, la medición guardada más reciente y la hora de la última
 * comprobación, que es la de esa medición (C-ESTADO-MEDICION-10-MIN: se guarda cada una, así que la
 * hora es real; antes se tomaba la marca del reloj, que corre aunque la medición no corra).
 */
export async function leerMediciones(db: D1Database): Promise<{
  porDia: Map<string, DiaGuardado['m']>;
  ultima: Medicion | null;
  comprobado: string | null;
}> {
  const dias = await db
    .prepare(
      `SELECT fecha, datos FROM estado_dias WHERE fecha >= date('now', '-${DIAS_HISTORIAL_ESTADO} days')
       ORDER BY fecha`,
    )
    .all<{ fecha: string; datos: string }>();
  const porDia = new Map<string, DiaGuardado['m']>();
  let ultima: Medicion | null = null;
  for (const f of dias.results ?? []) {
    const d = leerDia(f.datos);
    porDia.set(f.fecha, d.m);
    if (d.u && (!ultima || d.u.en > ultima.en)) ultima = d.u;
  }
  return { porDia, ultima, comprobado: ultima?.en ?? null };
}

// ─────────────────────────────── Incidentes guardados

type FilaIncidente = {
  id: string;
  tipo: 'incidente' | 'mantenimiento';
  origen: 'equipo' | 'automatico' | 'publicacion';
  clave: string | null;
  titulo_es: string;
  titulo_en: string;
  componentes: string;
  gravedad: GravedadIncidente;
  estado: EstadoIncidente;
  inicio: string;
  fin: string | null;
  fin_previsto: string | null;
  creado_por: string;
  creado_en: string;
};
type FilaActualizacion = {
  id: string;
  incidente_id: string;
  estado: EstadoIncidente;
  texto_es: string;
  texto_en: string;
  creado_por: string;
  creado_en: string;
};

/** SQLite guarda «AAAA-MM-DD HH:MM:SS» (UTC); la página trabaja en ISO con su «Z». */
export function aIso(t: string): string {
  if (!t) return t;
  if (t.includes('T')) return t.endsWith('Z') || /[+-]\d\d:\d\d$/.test(t) ? t : `${t}Z`;
  return `${t.replace(' ', 'T')}Z`;
}
/** ISO → «AAAA-MM-DD HH:MM:SS» para guardar y comparar con datetime('now'). */
export const aSql = (iso: string) => new Date(iso).toISOString().slice(0, 19).replace('T', ' ');

const componentesDe = (json: string): ComponenteEstado[] => {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v)
      ? COMPONENTES_ESTADO.filter((c) => (v as unknown[]).includes(c))
      : [...COMPONENTES_ESTADO];
  } catch {
    return [...COMPONENTES_ESTADO];
  }
};

/** Los incidentes que importan a la página: abiertos, programados y los de los últimos 90 días. */
export async function leerIncidentes(
  db: D1Database,
): Promise<{ incidentes: FilaIncidente[]; actualizaciones: FilaActualizacion[] }> {
  const incidentes = (
    await db
      .prepare(
        `SELECT id, tipo, origen, clave, titulo_es, titulo_en, componentes, gravedad, estado, inicio, fin,
                fin_previsto, creado_por, creado_en
         FROM estado_incidentes
         WHERE inicio > datetime('now', '-${DIAS_HISTORIAL_ESTADO + 1} days')
            OR estado NOT IN ('resuelto', 'completado')
         ORDER BY inicio DESC LIMIT 300`,
      )
      .all<FilaIncidente>()
  ).results;
  if (!incidentes.length) return { incidentes, actualizaciones: [] };
  const ids = incidentes.map((i) => i.id);
  const actualizaciones = (
    await db
      .prepare(
        `SELECT id, incidente_id, estado, texto_es, texto_en, creado_por, creado_en
         FROM estado_actualizaciones
         WHERE incidente_id IN (SELECT value FROM json_each(?))
         ORDER BY creado_en DESC, rowid DESC`,
      )
      .bind(JSON.stringify(ids))
      .all<FilaActualizacion>()
  ).results;
  return { incidentes, actualizaciones };
}

/** Un mantenimiento programado que ya empezó y no ha terminado cuenta como «en curso» (sin escribir). */
function estadoVisto(i: FilaIncidente, ahora: number): EstadoIncidente {
  if (i.tipo !== 'mantenimiento' || i.estado !== 'programado') return i.estado;
  const empieza = Date.parse(aIso(i.inicio));
  const termina = i.fin_previsto ? Date.parse(aIso(i.fin_previsto)) : Infinity;
  if (ahora >= termina) return 'completado';
  return ahora >= empieza ? 'en_curso' : 'programado';
}

/** El incidente tal como lo ve el público: sin origen, sin quién lo escribió, sin claves. */
function aPublico(i: FilaIncidente, acts: FilaActualizacion[], ahora: number): IncidentePublico {
  const estado = estadoVisto(i, ahora);
  const finVisto = i.fin ?? (estado === 'completado' && i.fin_previsto ? i.fin_previsto : null);
  return {
    id: i.id,
    tipo: i.tipo,
    tituloEs: i.titulo_es,
    tituloEn: i.titulo_en,
    gravedad: i.gravedad,
    estado,
    componentes: componentesDe(i.componentes),
    inicio: aIso(i.inicio),
    fin: finVisto ? aIso(finVisto) : null,
    finPrevisto: i.fin_previsto ? aIso(i.fin_previsto) : null,
    actualizaciones: acts.map((a): ActualizacionPublica => ({
      estado: a.estado,
      textoEs: a.texto_es,
      textoEn: a.texto_en,
      en: aIso(a.creado_en),
    })),
  };
}

const DIA_MS = 86_400_000;

/**
 * Las barras de 90 días de un componente. C-ESTADO-MEDIDO: cada día sale de sus minutos medidos y de
 * los incidentes que lo tocaron; un día sin medición ni incidente es «Sin datos» (nunca verde). La
 * disponibilidad = 1 − minutos perdidos ÷ minutos observados (la degradación pesa 0,3 como en
 * Statuspage); los días sin observar no cuentan.
 */
export function diasDe(
  componente: ComponenteEstado,
  incidentes: IncidentePublico[],
  ahora: number,
  porDia: Map<string, DiaGuardado['m']> = new Map(),
): { dias: DiaEstado[]; disponibilidad: number | null; medidoDesde: string | null } {
  const hoy = Date.UTC(
    new Date(ahora).getUTCFullYear(),
    new Date(ahora).getUTCMonth(),
    new Date(ahora).getUTCDate(),
  );
  const propios = incidentes.filter(
    (i) => i.tipo === 'incidente' && i.componentes.includes(componente),
  );
  const dias: DiaEstado[] = [];
  let observados = 0;
  let perdidos = 0;
  let medidoDesde: string | null = null;
  for (let k = DIAS_HISTORIAL_ESTADO - 1; k >= 0; k--) {
    const ini = hoy - k * DIA_MS;
    const finDia = Math.min(ini + DIA_MS, ahora);
    const fecha = new Date(ini).toISOString().slice(0, 10);
    const [medidos, degradados, caidos] = porDia.get(fecha)?.[componente] ?? [0, 0, 0];
    let hayIncidenteDia = false;
    let minutosMayor = 0;
    let minutosIncidente = 0;
    let perdidoIncidente = 0;
    const incidentesDia: string[] = [];
    for (const i of propios) {
      const a = Math.max(Date.parse(i.inicio), ini);
      const b = Math.min(i.fin ? Date.parse(i.fin) : ahora, finDia);
      if (b <= a) continue;
      const n = NIVEL_DE_GRAVEDAD[i.gravedad];
      hayIncidenteDia = true;
      incidentesDia.push(i.id);
      const m = (b - a) / 60_000;
      minutosIncidente += m;
      if (n === 'caida') minutosMayor += m;
      perdidoIncidente += n === 'caida' ? m : m * 0.3;
    }
    const perdidoMedido = caidos + degradados * 0.3;
    if (!medidoDesde && (medidos > 0 || minutosIncidente > 0)) medidoDesde = fecha;
    // C-ESTADO-VENTANITA-DIA: lo observado y lo perdido de ESE día.
    let obsDia = 0;
    let perdDia = 0;
    if (medidos > 0) {
      obsDia = medidos;
      perdDia = Math.min(medidos, Math.max(perdidoMedido, perdidoIncidente));
    } else if (minutosIncidente > 0) {
      // Sin medición ese día, pero el equipo registró el incidente: se observa el día entero.
      obsDia = Math.max(0, (finDia - ini) / 60_000);
      perdDia = Math.min(obsDia, perdidoIncidente);
    }
    observados += obsDia;
    perdidos += perdDia;
    const dispDia =
      obsDia > 0 ? Math.max(0, Math.floor((1 - perdDia / obsDia) * 10_000) / 100) : null;
    // C-ESTADO-BARRA-SOSTENIDA: rojo solo con una caída confirmada y sostenida de un servicio central.
    const nivel = nivelDelDia({
      disponibilidad: dispDia,
      central: COMPONENTES_CENTRALES.includes(componente),
      minutosCaida: Math.max(caidos, minutosMayor),
      hayIncidente: hayIncidenteDia,
    });
    dias.push({
      fecha,
      nivel,
      minutos: Math.round(Math.max(minutosIncidente, caidos + degradados)),
      medidos,
      disponibilidad: dispDia,
      degradados,
      caidos,
      incidentes: incidentesDia,
    });
  }
  // C-ESTADO-DISPONIBILIDAD-MEDIDA: sin 24 horas observadas no hay porcentaje (sería presumir).
  const disponibilidad =
    observados >= MINUTOS_PARA_DISPONIBILIDAD
      ? Math.max(0, Math.round((1 - perdidos / observados) * 10_000) / 100)
      : null;
  return { dias, disponibilidad, medidoDesde };
}

/** Arma el estado público con lo guardado y la última medición. Sin escribir nada. */
export async function calcularEstadoPublico(
  db: D1Database,
  ahora = Date.now(),
): Promise<EstadoPublico> {
  let guardado: Awaited<ReturnType<typeof leerIncidentes>> = {
    incidentes: [],
    actualizaciones: [],
  };
  let mediciones: Awaited<ReturnType<typeof leerMediciones>> = {
    porDia: new Map(),
    ultima: null,
    comprobado: null,
  };
  try {
    [guardado, mediciones] = await Promise.all([leerIncidentes(db), leerMediciones(db)]);
  } catch (e) {
    // Si ni siquiera se puede leer, todo es «Sin datos»: nunca se dice que funciona.
    console.error('estado público: no se pudo leer el estado guardado', e);
  }
  const porIncidente = new Map<string, FilaActualizacion[]>();
  for (const a of guardado.actualizaciones)
    porIncidente.set(a.incidente_id, [...(porIncidente.get(a.incidente_id) ?? []), a]);
  const todos = guardado.incidentes.map((i) => aPublico(i, porIncidente.get(i.id) ?? [], ahora));
  const filaDe = new Map(guardado.incidentes.map((i) => [i.id, i]));

  const activos = todos.filter(
    (i) =>
      (i.tipo === 'incidente' && !esEstadoCerrado(i.estado)) ||
      (i.tipo === 'mantenimiento' && i.estado === 'en_curso'),
  );
  const mantenimientos = todos
    .filter((i) => i.tipo === 'mantenimiento' && i.estado === 'programado')
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const historial = todos
    .filter((i) => esEstadoCerrado(i.estado))
    .filter((i) => {
      // Una publicación que pasó rápido es rutina: no queda en el historial público.
      if (filaDe.get(i.id)?.origen !== 'publicacion') return true;
      const dura = (Date.parse(i.fin ?? i.inicio) - Date.parse(i.inicio)) / 60_000;
      return dura >= MINUTOS_PUBLICACION_EN_HISTORIAL;
    })
    .slice(0, 60);

  // C-ESTADO-MEDIDO: el estado de ahora es la medición más reciente si tiene menos de 4 minutos.
  const ultima = mediciones.ultima;
  const comprobado = mediciones.comprobado;
  const vigente = !!ultima && !!comprobado && ahora - Date.parse(comprobado) <= MS_MEDICION_VIGENTE;
  const niveles = vigente ? nivelesPublicos(ultima) : nivelesEn('sin_datos');
  let desde: string | null = null;
  for (const i of activos) {
    const n: NivelEstado =
      i.tipo === 'mantenimiento' ? 'mantenimiento' : NIVEL_DE_GRAVEDAD[i.gravedad];
    for (const c of i.componentes) niveles[c] = peorNivel(niveles[c], n);
    if (i.tipo === 'incidente' && (!desde || i.inicio < desde)) desde = i.inicio;
  }
  const general = COMPONENTES_ESTADO.reduce<NivelEstado>(
    (g, c) => peorNivel(g, niveles[c]),
    'operativo',
  );
  if (!desde && general !== 'operativo' && general !== 'sin_datos') {
    const mant = activos.find((i) => i.tipo === 'mantenimiento');
    desde =
      general === 'mantenimiento' && mant
        ? mant.inicio
        : (ultima?.desde ?? ultima?.en ?? new Date(ahora).toISOString());
  }
  return {
    generado: new Date(ahora).toISOString(),
    general,
    comprobado,
    desde: general === 'operativo' || general === 'sin_datos' ? null : desde,
    componentes: COMPONENTES_ESTADO.map((clave) => ({
      clave,
      nivel: niveles[clave],
      ...diasDe(clave, todos, ahora, mediciones.porDia),
    })),
    activos,
    mantenimientos,
    historial,
  };
}

// ─────────────────────────────── Caché (mirar no escribe y lee poco)

const cache = new WeakMap<D1Database, { hasta: number; datos: EstadoPublico }>();

/** El estado público, leído como mucho una vez cada 45 segundos por servidor. */
export async function estadoPublicoConCache(db: D1Database): Promise<EstadoPublico> {
  const guardado = cache.get(baseReal(db));
  const ahora = Date.now();
  if (guardado && guardado.hasta > ahora) return guardado.datos;
  const datos = await calcularEstadoPublico(db, ahora);
  cache.set(baseReal(db), { hasta: ahora + CACHE_ESTADO_MS, datos });
  return datos;
}

/** Después de que el equipo publica algo, esta copia del servidor lo muestra de inmediato. */
export const olvidarCacheEstado = (db: D1Database) => cache.delete(baseReal(db));

// ─────────────────────────────── La página llega con sus datos

/** La página de estado (las dos direcciones que sirve el sitio). */
export const esPaginaEstado = (ruta: string) => ruta === '/status' || ruta === '/es/status';

/** JSON seguro dentro de un <script>: ningún «<» puede cerrar la etiqueta. */
export const jsonEnScript = (v: unknown) =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .replace(/\u2028|\u2029/g, ' ');

/** Una línea legible del estado de ahora, para quien lea la página sin JavaScript. */
export function resumenEstado(e: EstadoPublico, idioma: 'es' | 'en'): string {
  const general =
    e.general === 'operativo'
      ? idioma === 'en'
        ? 'All systems operational'
        : 'Todos los sistemas funcionan'
      : e.general === 'sin_datos'
        ? idioma === 'en'
          ? 'Status unknown: no recent data'
          : 'Estado desconocido: sin datos recientes'
        : NOMBRES_NIVEL[e.general][idioma];
  const afectados = e.componentes
    .filter((c) => c.nivel !== 'operativo')
    .map((c) => `${NOMBRES_COMPONENTES[c.clave][idioma]}: ${NOMBRES_NIVEL[c.nivel][idioma]}`);
  const hora = e.comprobado
    ? `${idioma === 'en' ? 'Last checked' : 'Última comprobación'} ${e.comprobado.slice(0, 16).replace('T', ' ')} UTC`
    : idioma === 'en'
      ? 'Not checked yet'
      : 'Sin comprobaciones todavía';
  return [general, ...afectados, hora].join(' · ');
}

/**
 * C-ESTADO-MEDIDO (16 dic 2026, Gerencia: «la página no debe quedarse en "Cargando el estado…"»): el
 * servidor pone el estado de ahora DENTRO de la página al servirla (script JSON que la página lee al
 * abrir) y cambia «Cargando…» por el resumen, para quien la lea sin JavaScript. Usa la misma caché de
 * 45 s: servir la página no añade lecturas.
 */
export async function conEstadoInicial(
  res: Response,
  ruta: string,
  db: D1Database | undefined,
): Promise<Response> {
  if (!esPaginaEstado(ruta) || !res.headers.get('content-type')?.includes('text/html')) return res;
  // C-ESTADO-HTML-FRESCO: la plantilla no identifica el estado actual. Evitar que el
  // navegador o el borde guarden también el HTML de respaldo si falla la lectura.
  const pagina = new Response(res.body, res);
  pagina.headers.set('Cache-Control', 'no-store');
  pagina.headers.delete('etag');
  pagina.headers.delete('last-modified');
  pagina.headers.delete('content-length');
  if (!db || !pagina.body || typeof HTMLRewriter === 'undefined') return pagina;
  let e: EstadoPublico;
  try {
    e = await estadoPublicoConCache(db);
  } catch (x) {
    console.error('estado público: no se pudo poner en la página', x);
    return pagina;
  }
  const idioma = ruta.startsWith('/es/') ? 'es' : 'en';
  return new HTMLRewriter()
    .on('p.est-cargando', {
      element(el) {
        el.setInnerContent(resumenEstado(e, idioma));
        el.after(detalleEstado(e, idioma), { html: true });
      },
    })
    .on('body', {
      element(el) {
        el.append(
          `<script id="estado-inicial" type="application/json">${jsonEnScript(e)}</script>`,
          { html: true },
        );
      },
    })
    .transform(pagina);
}

// ─────────────────────────────── Escribir (equipo, publicación y reloj)

export type NuevoIncidente = {
  tipo: 'incidente' | 'mantenimiento';
  origen: 'equipo' | 'automatico' | 'publicacion';
  clave?: string | null;
  tituloEs: string;
  tituloEn: string;
  componentes: ComponenteEstado[];
  gravedad: GravedadIncidente;
  estado: EstadoIncidente;
  inicio: string;
  finPrevisto?: string | null;
  textoEs: string;
  textoEn: string;
  creadoPor: string;
  /** C-ESTADO-HORA-ACTUALIZACION: hora de la primera actualización (si no, ahora). */
  en?: string | null;
};

/** Crea el incidente con su primera actualización. Devuelve su id (o null si la clave ya existía). */
export async function crearIncidente(db: D1Database, n: NuevoIncidente): Promise<string | null> {
  const id = nuevoId();
  const cerrado = esEstadoCerrado(n.estado);
  const r = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO estado_incidentes
           (id, tipo, origen, clave, titulo_es, titulo_en, componentes, gravedad, estado, inicio, fin,
            fin_previsto, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        n.tipo,
        n.origen,
        n.clave ?? null,
        n.tituloEs,
        n.tituloEn,
        JSON.stringify(n.componentes),
        n.gravedad,
        n.estado,
        aSql(n.inicio),
        cerrado ? aSql(n.en ?? new Date().toISOString()) : null,
        n.finPrevisto ? aSql(n.finPrevisto) : null,
        n.creadoPor,
      ),
    db
      .prepare(
        `INSERT INTO estado_actualizaciones (id, incidente_id, estado, texto_es, texto_en, creado_por, creado_en)
         SELECT ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now'))
         WHERE EXISTS (SELECT 1 FROM estado_incidentes WHERE id = ?)`,
      )
      .bind(
        nuevoId(),
        id,
        n.estado,
        n.textoEs,
        n.textoEn,
        n.creadoPor,
        n.en ? aSql(n.en) : null,
        id,
      ),
  ]);
  olvidarCacheEstado(db);
  return r[0]?.meta.changes ? id : null;
}

/**
 * Publica una actualización («qué estamos haciendo ahora»). C-ESTADO-HORA-ACTUALIZACION: puede llevar la
 * hora en que pasó (`en`), aunque se cargue después y en otro orden. El paso del incidente queda SIEMPRE
 * en el de su actualización más nueva; si esa cierra, el fin es su hora (o el `fin` dado).
 */
/**
 * C-ESTADO-RAFAGA-CORTA: cuando los errores pararon y el incidente automático pasa a «Vigilando», su
 * gravedad baja a «menor»: la página marca lentitud (amarillo), no interrupción, hasta que se resuelva.
 */
async function bajarAGravedadMenor(db: D1Database, id: string): Promise<void> {
  await db
    .prepare(
      "UPDATE estado_incidentes SET gravedad = 'menor', actualizado_en = datetime('now') WHERE id = ? AND gravedad <> 'menor'",
    )
    .bind(id)
    .run();
  olvidarCacheEstado(db);
}

export async function actualizarIncidente(
  db: D1Database,
  id: string,
  a: {
    estado: EstadoIncidente;
    textoEs: string;
    textoEn: string;
    creadoPor: string;
    fin?: string;
    en?: string;
  },
): Promise<void> {
  const ultima = `(SELECT u.%s FROM estado_actualizaciones u WHERE u.incidente_id = estado_incidentes.id
                    ORDER BY u.creado_en DESC, u.rowid DESC LIMIT 1)`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO estado_actualizaciones (id, incidente_id, estado, texto_es, texto_en, creado_por, creado_en)
         VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`,
      )
      .bind(nuevoId(), id, a.estado, a.textoEs, a.textoEn, a.creadoPor, a.en ? aSql(a.en) : null),
    db
      .prepare(
        `UPDATE estado_incidentes SET estado = ${ultima.replace('%s', 'estado')},
           fin = CASE WHEN ${ultima.replace('%s', 'estado')} IN ('resuelto', 'completado')
                 THEN COALESCE(?, ${ultima.replace('%s', 'creado_en')}) ELSE NULL END,
           actualizado_en = datetime('now') WHERE id = ?`,
      )
      .bind(a.fin ? aSql(a.fin) : null, id),
  ]);
  olvidarCacheEstado(db);
}

const TEXTOS_AUTO = {
  tituloEs: 'Errores intermitentes en las apps',
  tituloEn: 'Intermittent errors in the apps',
  investigandoEs:
    'Estamos investigando errores intermitentes. Algunas pantallas pueden tardar en cargar o mostrar un error; si te pasa, vuelve a intentarlo en un momento.',
  investigandoEn:
    'We are investigating intermittent errors. Some screens may load slowly or show an error; if that happens, please try again in a moment.',
  vigilandoEs: 'Los errores se detuvieron. Seguimos vigilando que todo funcione con normalidad.',
  vigilandoEn: 'The errors have stopped. We are monitoring to make sure everything stays normal.',
  resueltoEs: 'Todo funciona con normalidad. Gracias por tu paciencia.',
  resueltoEn: 'Everything is working normally. Thank you for your patience.',
  publicacionTituloEs: 'Actualización de la plataforma',
  publicacionTituloEn: 'Platform update',
  publicacionEs:
    'Estamos publicando una actualización. Durante unos minutos algunas pantallas pueden tardar en cargar; vuelve a intentarlo en un momento.',
  publicacionEn:
    'We are rolling out an update. For a few minutes some screens may load slowly; please try again in a moment.',
  publicacionListaEs: 'La actualización terminó. Todo funciona con normalidad.',
  publicacionListaEn: 'The update is complete. Everything is working normally.',
} as const;

/** C-ESTADO-SIN-DESPLIEGUES: cuántas publicaciones guarda el registro interno. */
export const PUBLICACIONES_EN_REGISTRO = 30;
const CLAVE_PUBLICACIONES = 'estado_publicaciones';

/**
 * C-ESTADO-SIN-DESPLIEGUES (16 dic 2026, Gerencia, como GitHub, Stripe y Uber): una publicación ya NO
 * abre una entrada pública. Publicamos muchas veces al día y una página llena de «actualizaciones»
 * tapa los incidentes reales. La publicación queda SOLO en el registro interno (una fila de config,
 * las últimas 30), que ve el equipo en «Estado público». El mantenimiento público es solo el que el
 * equipo programa a mano, con inicio y fin. Devuelve si la versión es nueva en el registro.
 */
export async function registrarPublicacion(
  db: D1Database,
  version: string,
  ahora = Date.now(),
): Promise<boolean> {
  const previas = await leerPublicaciones(db);
  if (previas.some((p) => p.version === version)) return false;
  const lista = [{ version, en: new Date(ahora).toISOString() }, ...previas].slice(
    0,
    PUBLICACIONES_EN_REGISTRO,
  );
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?1, ?2)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_PUBLICACIONES, JSON.stringify(lista))
    .run();
  return true;
}

/** Las últimas publicaciones (la más nueva primero), solo para el equipo. */
export async function leerPublicaciones(
  db: D1Database,
): Promise<{ version: string; en: string }[]> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_PUBLICACIONES)
    .first<{ valor: string }>();
  try {
    const v = JSON.parse(f?.valor ?? '[]') as unknown;
    return Array.isArray(v)
      ? v.filter(
          (x): x is { version: string; en: string } =>
            typeof x?.version === 'string' && typeof x?.en === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

/**
 * La vuelta del reloj (cada minuto). Sin nada abierto y sin ráfagas: dos lecturas, cero escrituras.
 * - Cierra el mantenimiento de una publicación cuando ya corre la versión nueva (o venció su tiempo).
 * - Abre un incidente automático si un componente cae (rojo) y no hay otro incidente abierto.
 * - Pasa el automático a «Vigilando» tras 10 minutos sin errores y a «Resuelto» tras 30, salvo que
 *   el equipo ya lo haya tomado (escribió una actualización): entonces lo cierra el equipo.
 */
export async function vueltaEstadoPublico(
  db: D1Database,
  ahora = Date.now(),
  version = VERSION_SERVIDOR.commit,
  /** C-ESTADO-AVISA-EQUIPO: con el entorno, el equipo se entera al entrar en amarillo o rojo. */
  env?: Env,
): Promise<{ abiertos: number; cambios: string[] }> {
  const cambios: string[] = [];
  const abiertos = (
    await db
      .prepare(
        `SELECT i.id, i.tipo, i.origen, i.clave, i.estado, i.gravedad, i.fin_previsto,
                (SELECT COUNT(*) FROM estado_actualizaciones a WHERE a.incidente_id = i.id AND a.creado_por != '') AS del_equipo,
                (SELECT MAX(a.creado_en) FROM estado_actualizaciones a WHERE a.incidente_id = i.id AND a.estado = i.estado) AS ultima
         FROM estado_incidentes i WHERE i.estado NOT IN ('resuelto', 'completado')`,
      )
      .all<{
        id: string;
        tipo: string;
        origen: string;
        clave: string | null;
        estado: EstadoIncidente;
        gravedad: string;
        fin_previsto: string | null;
        del_equipo: number;
        ultima: string | null;
      }>()
  ).results;

  // 1. La publicación terminó: corre la versión anunciada, o pasó su tiempo.
  for (const p of abiertos.filter((a) => a.origen === 'publicacion')) {
    const anunciada = (p.clave ?? '').replace(/^publicacion:/, '');
    const llego =
      !!version && !!anunciada && (version.startsWith(anunciada) || anunciada.startsWith(version));
    const vencio = p.fin_previsto ? ahora >= Date.parse(aIso(p.fin_previsto)) : false;
    if (llego || vencio) {
      await actualizarIncidente(db, p.id, {
        estado: 'completado',
        textoEs: TEXTOS_AUTO.publicacionListaEs,
        textoEn: TEXTOS_AUTO.publicacionListaEn,
        creadoPor: '',
      });
      cambios.push(`publicacion completada ${p.id}`);
    }
  }

  const incidentesAbiertos = abiertos.filter((a) => a.tipo === 'incidente');
  const automatico = incidentesAbiertos.find((a) => a.origen === 'automatico' && !a.del_equipo);
  // C-ESTADO-MEDIDO: la medición del minuto queda guardada (una escritura) para la página y las barras.
  const med = await medir(db, ahora);
  const guardada = await guardarMedicionConAviso(db, med).catch((e: unknown) => {
    console.error('estado público: no se pudo guardar la medición', e);
    return null;
  });
  // C-ESTADO-AVISA-EQUIPO: solo al entrar en amarillo o rojo y al volver a verde.
  if (guardada?.transicion && env) {
    const { avisarEstadoEquipo } = await import('./estadoAvisos');
    await avisarEstadoEquipo(env, db, guardada.transicion);
    cambios.push(`aviso al equipo: ${guardada.transicion.tipo} ${guardada.transicion.nivel}`);
  }
  const det = { sinDatos: false, desde: med.desde ?? med.en };
  // C-ESTADO-RAFAGA-CORTA: el sistema abre un incidente solo con una interrupción que se repitió.
  const caidos = guardada?.confirmada ?? [];

  // 2. Un componente cayó y nadie abrió un incidente: lo abre el sistema.
  if (caidos.length && !incidentesAbiertos.length) {
    const afectados = COMPONENTES_ESTADO.filter(
      (c) => med.niveles[c] !== 'operativo' && med.niveles[c] !== 'sin_datos',
    );
    await crearIncidente(db, {
      tipo: 'incidente',
      origen: 'automatico',
      tituloEs: TEXTOS_AUTO.tituloEs,
      tituloEn: TEXTOS_AUTO.tituloEn,
      componentes: afectados,
      gravedad: 'mayor',
      estado: 'investigando',
      inicio: det.desde ?? new Date(ahora).toISOString(),
      textoEs: TEXTOS_AUTO.investigandoEs,
      textoEn: TEXTOS_AUTO.investigandoEn,
      creadoPor: '',
    });
    cambios.push(`incidente automático abierto (${afectados.join(', ')})`);
    return { abiertos: abiertos.length + 1, cambios };
  }

  // 3. El automático (sin el equipo) se calma solo.
  if (automatico && !det.sinDatos) {
    if (automatico.estado === 'investigando' || automatico.estado === 'identificado') {
      const calma = await detectar(db, MINUTOS_PARA_VIGILAR);
      if (!calma.sinDatos && COMPONENTES_ESTADO.every((c) => calma.niveles[c] === 'operativo')) {
        await actualizarIncidente(db, automatico.id, {
          estado: 'vigilando',
          textoEs: TEXTOS_AUTO.vigilandoEs,
          textoEn: TEXTOS_AUTO.vigilandoEn,
          creadoPor: '',
        });
        await bajarAGravedadMenor(db, automatico.id);
        cambios.push(`automático vigilando ${automatico.id}`);
      }
    } else if (automatico.estado === 'vigilando' && automatico.ultima) {
      // Ya vigilando (los errores pararon): deja de pintar «interrupción» en la página.
      if (automatico.gravedad !== 'menor') await bajarAGravedadMenor(db, automatico.id);
      const desdeVigilando = ahora - Date.parse(aIso(automatico.ultima));
      const quedan = MINUTOS_PARA_RESOLVER - MINUTOS_PARA_VIGILAR;
      if (desdeVigilando >= quedan * 60_000) {
        const calma = await detectar(db, MINUTOS_PARA_RESOLVER);
        if (!calma.sinDatos && COMPONENTES_ESTADO.every((c) => calma.niveles[c] === 'operativo')) {
          await actualizarIncidente(db, automatico.id, {
            estado: 'resuelto',
            textoEs: TEXTOS_AUTO.resueltoEs,
            textoEn: TEXTOS_AUTO.resueltoEn,
            creadoPor: '',
            // El incidente terminó cuando se calmó (al pasar a «Vigilando»), no ahora.
            fin: aIso(automatico.ultima),
          });
          cambios.push(`automático resuelto ${automatico.id}`);
        }
      }
    }
  }
  return { abiertos: abiertos.length, cambios };
}

// ─────────────────────────────── Candado de textos públicos

/**
 * Palabras que nunca salen en la página pública: piezas internas, proveedores y lenguaje de empresa
 * pequeña (C-SIN-STARTUP) o de «asistente virtual» (C-CAMILA-SIN-AVISO). El servidor rechaza el texto.
 */
export const PALABRAS_PROHIBIDAS_ESTADO =
  /\b(d1|sql|sqlite|query|consulta sql|tabla|tablas|table|tables|cloudflare|yadominios|sitios\.dev|stripe|twilio|expo|eas|worker|workers|superadmin|errores_servidor|stack|pila|endpoint|deploy|commit|github|beta|piloto|pilot|startup|asistente virtual|virtual assistant|chatbot|tumbite)\b/i;

/** La primera palabra prohibida de los textos, o null si están limpios. */
export function palabraProhibida(...textos: string[]): string | null {
  for (const t of textos) {
    const m = PALABRAS_PROHIBIDAS_ESTADO.exec(t);
    if (m) return m[0];
  }
  return null;
}

/** Mismo dato de la respuesta interactiva, también legible antes de ejecutar la app. */
export function detalleEstado(e: EstadoPublico, idioma: 'es' | 'en'): string {
  const es = idioma === 'es';
  const seguro = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const fecha = (s: string) =>
    `<time datetime="${seguro(s)}">${seguro(s.replace('T', ' ').replace(/Z$/, ' UTC'))}</time>`;
  const porcentaje = (n: number | null) =>
    n === null
      ? es
        ? 'Sin datos suficientes'
        : 'Not enough data'
      : n.toLocaleString(idioma, { maximumFractionDigits: 3 }) + '%';
  const filas = e.componentes
    .map(
      (c) =>
        `<tr><th scope="row">${NOMBRES_COMPONENTES[c.clave][idioma]}</th><td>${NOMBRES_NIVEL[c.nivel][idioma]}</td><td>${porcentaje(c.disponibilidad)}</td></tr>`,
    )
    .join('');
  const grupo = (titulo: string, lista: IncidentePublico[]) =>
    `<section><h2>${titulo}</h2>${lista.map((i) => `<article><h3>${seguro(es ? i.tituloEs : i.tituloEn)}</h3><p>${NOMBRES_ESTADO_INCIDENTE[i.estado][idioma]} · ${fecha(i.inicio)}${i.fin ? ' — ' + fecha(i.fin) : ''}</p>${i.actualizaciones.map((a) => `<p>${fecha(a.en)} · ${seguro(es ? a.textoEs : a.textoEn)}</p>`).join('')}</article>`).join('') || (es ? '<p>Sin registros.</p>' : '<p>No entries.</p>')}</section>`;
  return (
    `<section><h2>${es ? 'Servicios' : 'Services'}</h2>${fecha(e.generado)}<div style="overflow:auto"><table><thead><tr><th>${es ? 'Servicio' : 'Service'}</th><th>${es ? 'Estado' : 'Status'}</th><th>${es ? 'Disponibilidad' : 'Uptime'}</th></tr></thead><tbody>${filas}</tbody></table></div></section>` +
    grupo(es ? 'Incidentes activos' : 'Active incidents', e.activos) +
    grupo(es ? 'Mantenimientos' : 'Maintenance', e.mantenimientos) +
    grupo(es ? 'Historial de incidentes' : 'Incident history', e.historial)
  );
}
