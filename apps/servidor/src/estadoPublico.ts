/* eslint-disable security/detect-object-injection -- las claves son componentes, niveles, gravedades y estados de las listas cerradas de la página de estado (validadas con zod en el servidor) */
import {
  COMPONENTES_ESTADO,
  DIAS_HISTORIAL_ESTADO,
  NIVEL_DE_GRAVEDAD,
  PRIMER_DIA_ESTADO,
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
 * mucho cada 45 segundos por servidor (caché en memoria y caché de borde). Abrir y cerrar lo
 * automático lo hace el reloj, una vez por minuto, y solo escribe cuando algo cambia.
 *
 * Nada interno sale de aquí: ni rutas, ni mensajes de error, ni nombres de tablas o proveedores, ni
 * quién escribió. La respuesta pública se arma campo por campo (`aPublico`).
 */

/** Errores en cinco minutos de un componente para pintarlo amarillo o rojo. */
export const UMBRAL_COMPONENTE = { degradado: 25, caida: 100 } as const;
/** Errores de base ocupada en cinco minutos (afectan a todo) para amarillo o rojo. */
export const UMBRAL_SATURACION = { degradado: 15, caida: 60 } as const;
/** Minutos sin errores para pasar un incidente automático a «Vigilando» y luego a «Resuelto». */
export const MINUTOS_PARA_VIGILAR = 10;
export const MINUTOS_PARA_RESOLVER = 30;
/** Cuánto vive la respuesta pública en memoria (y en el borde). */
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

const SATURACION =
  /overloaded|too many requests|database is locked|D1_ERROR|storage operation exceeded|Network connection lost|exceeded its CPU/i;

/** A qué componente público pertenece una ruta del servidor (solo para contar; nunca se publica). */
export function componenteDeRuta(ruta: string): ComponenteEstado {
  const r = ruta.toLowerCase();
  if (/stripe|pago|cobro|recarga|saldo|billetera|retiro|reembolso|propina/.test(r)) return 'pagos';
  if (/^\/datos\/(repartidor|conductor|driver)\b/.test(r) || r.includes('/flex/ruta'))
    return 'driver';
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
  /** Solo para el superadmin: cuántos errores por componente y de saturación. */
  cuentas: Record<ComponenteEstado, number> & { saturacion: number };
};

const nivelesEn = (n: NivelEstado) =>
  Object.fromEntries(COMPONENTES_ESTADO.map((c) => [c, n])) as Record<
    ComponenteEstado,
    NivelEstado
  >;

/** Lee los errores de los últimos `minutos` y dice el nivel de cada componente. Una consulta. */
export async function detectar(db: D1Database, minutos = 5): Promise<Deteccion> {
  const cuentas = {
    ...(Object.fromEntries(COMPONENTES_ESTADO.map((c) => [c, 0])) as Record<
      ComponenteEstado,
      number
    >),
    saturacion: 0,
  };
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
    if (SATURACION.test(f.mensaje)) cuentas.saturacion++;
    else cuentas[componenteDeRuta(f.ruta)]++;
  }
  const global: NivelEstado =
    cuentas.saturacion >= UMBRAL_SATURACION.caida
      ? 'caida'
      : cuentas.saturacion >= UMBRAL_SATURACION.degradado
        ? 'degradado'
        : 'operativo';
  const niveles = nivelesEn('operativo');
  for (const c of COMPONENTES_ESTADO) {
    const propio: NivelEstado =
      cuentas[c] >= UMBRAL_COMPONENTE.caida
        ? 'caida'
        : cuentas[c] >= UMBRAL_COMPONENTE.degradado
          ? 'degradado'
          : 'operativo';
    niveles[c] = peorNivel(propio, global);
  }
  const algo = COMPONENTES_ESTADO.some((c) => niveles[c] !== 'operativo');
  return {
    niveles,
    desde: algo && filas[0] ? aIso(filas[0].creado_en) : null,
    sinDatos: false,
    cuentas,
  };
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

/** Las barras de 90 días de un componente (solo incidentes, como Statuspage; no mantenimientos). */
export function diasDe(
  componente: ComponenteEstado,
  incidentes: IncidentePublico[],
  ahora: number,
): { dias: DiaEstado[]; disponibilidad: number | null } {
  const hoy = Date.UTC(
    new Date(ahora).getUTCFullYear(),
    new Date(ahora).getUTCMonth(),
    new Date(ahora).getUTCDate(),
  );
  const primero = Date.parse(`${PRIMER_DIA_ESTADO}T00:00:00Z`);
  const propios = incidentes.filter(
    (i) => i.tipo === 'incidente' && i.componentes.includes(componente),
  );
  const dias: DiaEstado[] = [];
  let medidos = 0;
  let perdidos = 0;
  for (let k = DIAS_HISTORIAL_ESTADO - 1; k >= 0; k--) {
    const ini = hoy - k * DIA_MS;
    const finDia = Math.min(ini + DIA_MS, ahora);
    const fecha = new Date(ini).toISOString().slice(0, 10);
    if (ini < primero) {
      dias.push({ fecha, nivel: 'sin_datos', minutos: 0 });
      continue;
    }
    let nivel: NivelEstado = 'operativo';
    let minutos = 0;
    for (const i of propios) {
      const a = Math.max(Date.parse(i.inicio), ini);
      const b = Math.min(i.fin ? Date.parse(i.fin) : ahora, finDia);
      if (b <= a) continue;
      const n = NIVEL_DE_GRAVEDAD[i.gravedad];
      nivel = peorNivel(nivel, n);
      const m = (b - a) / 60_000;
      minutos += m;
      perdidos += n === 'caida' ? m : m * 0.3;
    }
    medidos += Math.max(0, (finDia - ini) / 60_000);
    dias.push({ fecha, nivel, minutos: Math.round(minutos) });
  }
  const disponibilidad =
    medidos > 0 ? Math.max(0, Math.round((1 - perdidos / medidos) * 10_000) / 100) : null;
  return { dias, disponibilidad };
}

/** Arma el estado público con lo guardado y la detección. Sin escribir nada. */
export async function calcularEstadoPublico(
  db: D1Database,
  ahora = Date.now(),
): Promise<EstadoPublico> {
  const deteccion = await detectar(db);
  let guardado: Awaited<ReturnType<typeof leerIncidentes>> = {
    incidentes: [],
    actualizaciones: [],
  };
  let sinIncidentes = false;
  try {
    guardado = await leerIncidentes(db);
  } catch (e) {
    console.error('estado público: no se pudieron leer los incidentes', e);
    sinIncidentes = true;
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

  const niveles = { ...deteccion.niveles };
  let desde: string | null = null;
  for (const i of activos) {
    const n: NivelEstado =
      i.tipo === 'mantenimiento' ? 'mantenimiento' : NIVEL_DE_GRAVEDAD[i.gravedad];
    for (const c of i.componentes) niveles[c] = peorNivel(niveles[c], n);
    if (i.tipo === 'incidente' && (!desde || i.inicio < desde)) desde = i.inicio;
  }
  if (sinIncidentes)
    for (const c of COMPONENTES_ESTADO) niveles[c] = peorNivel(niveles[c], 'degradado');
  const general = COMPONENTES_ESTADO.reduce<NivelEstado>(
    (g, c) => peorNivel(g, niveles[c]),
    'operativo',
  );
  if (!desde && general !== 'operativo') {
    const mant = activos.find((i) => i.tipo === 'mantenimiento');
    desde =
      general === 'mantenimiento' && mant
        ? mant.inicio
        : (deteccion.desde ?? new Date(ahora).toISOString());
  }
  return {
    generado: new Date(ahora).toISOString(),
    general,
    desde: general === 'operativo' ? null : desde,
    componentes: COMPONENTES_ESTADO.map((clave) => ({
      clave,
      nivel: niveles[clave],
      ...diasDe(clave, todos, ahora),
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
  const guardado = cache.get(db);
  const ahora = Date.now();
  if (guardado && guardado.hasta > ahora) return guardado.datos;
  const datos = await calcularEstadoPublico(db, ahora);
  cache.set(db, { hasta: ahora + CACHE_ESTADO_MS, datos });
  return datos;
}

/** Después de que el equipo publica algo, esta copia del servidor lo muestra de inmediato. */
export const olvidarCacheEstado = (db: D1Database) => cache.delete(db);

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

/** Lo abre una publicación (GitHub, firmado): un mantenimiento corto que el reloj cierra solo. */
export async function abrirMantenimientoPublicacion(
  db: D1Database,
  version: string,
  ahora = Date.now(),
): Promise<string | null> {
  return crearIncidente(db, {
    tipo: 'mantenimiento',
    origen: 'publicacion',
    clave: `publicacion:${version}`,
    tituloEs: TEXTOS_AUTO.publicacionTituloEs,
    tituloEn: TEXTOS_AUTO.publicacionTituloEn,
    componentes: [...COMPONENTES_ESTADO],
    gravedad: 'menor',
    estado: 'en_curso',
    inicio: new Date(ahora).toISOString(),
    finPrevisto: new Date(ahora + MINUTOS_MANTENIMIENTO_PUBLICACION * 60_000).toISOString(),
    textoEs: TEXTOS_AUTO.publicacionEs,
    textoEn: TEXTOS_AUTO.publicacionEn,
    creadoPor: '',
  });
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
): Promise<{ abiertos: number; cambios: string[] }> {
  const cambios: string[] = [];
  const abiertos = (
    await db
      .prepare(
        `SELECT i.id, i.tipo, i.origen, i.clave, i.estado, i.fin_previsto,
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
  const det = await detectar(db);
  const caidos = COMPONENTES_ESTADO.filter((c) => det.niveles[c] === 'caida');

  // 2. Un componente cayó y nadie abrió un incidente: lo abre el sistema.
  if (!det.sinDatos && caidos.length && !incidentesAbiertos.length) {
    const afectados = COMPONENTES_ESTADO.filter((c) => det.niveles[c] !== 'operativo');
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
        cambios.push(`automático vigilando ${automatico.id}`);
      }
    } else if (automatico.estado === 'vigilando' && automatico.ultima) {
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
