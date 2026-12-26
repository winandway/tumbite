import { distanciaKm } from '@tumbite/compartido';
import type { Env } from './env';
import { URL_RUTAS, cuerpoRutas, llaveRutas, TIEMPO_RUTA_MS } from './rutaPorCalles';

/**
 * C-RUTA-AL-PASAJERO (17 dic 2026, todos los países; pedido de los conductores de El Vigía): al
 * aceptar un viaje, Driver dibuja de una vez la ruta por las calles hasta el pasajero (y, ya con el
 * pasajero a bordo, hasta la parada o el destino), como DiDi e inDrive. Aquí se pide a Google Routes
 * la línea de ESA etapa.
 *
 * Reglas que no se tocan:
 * - Solo se dibuja sobre el mapa de Google (lo exigen los términos de Google): Android siempre, y el
 *   iPhone solo cuando su compilación trae el mapa de Google (C-MAPA-GOOGLE-EN-IPHONE). Sobre el mapa
 *   de Apple y en la web de Driver la app dibuja la línea recta como siempre. Esta ruta nunca sirve para cobrar.
 * - Se pide SIN tráfico (`TRAFFIC_UNAWARE`, plan Essentials de Routes: la línea sale en el mismo
 *   precio básico; con tráfico sería «Pro»). Es el mismo cuerpo que la cotización (`cuerpoRutas`).
 * - Tope propio por día, separado del de las cotizaciones (`TOPE_RUTAS_MAPA_DIA`), para que dibujar
 *   mapas nunca deje a los viajes sin precio por calles. Una fila por día en `contadores`.
 * - Sin llave, sin Google o sin tope: se responde 200 con `puntos: null` y la app deja la línea recta.
 *   Nunca un error para el conductor.
 * - La línea no se guarda en ninguna tabla: viaja una vez a la app y listo.
 */
export const TOPE_RUTAS_MAPA_DIA = 400;
/** Más lejos que esto entre el conductor y su destino, no se pide (un viaje de otra ciudad es raro). */
export const DISTANCIA_MAXIMA_KM = 150;

type Punto = { lat: number; lng: number };
export type EtapaRuta = 'recogida' | 'parada' | 'destino';

export type RutaMapa = {
  etapa: EtapaRuta;
  /** La línea en formato «encoded polyline» de Google (precisión 5), o null si no hay. */
  puntos: string | null;
  distanciaM: number | null;
  duracionS: number | null;
  /** Por qué no hay línea (para el registro; la app no lo muestra). */
  motivo: string;
};

/** A dónde va el conductor ahora: la recogida, la parada que toca o el destino. */
export function etapaDelViaje(
  viaje: {
    estado: string;
    origen: Punto;
    destino: Punto;
  },
  paradas: readonly { lat: number; lng: number; estado: string }[],
): { etapa: EtapaRuta; hacia: Punto } {
  if (viaje.estado !== 'en_curso') return { etapa: 'recogida', hacia: viaje.origen };
  // Igual que la pantalla: la parada en la que está o la que sigue.
  const toca = paradas.find((p) => p.estado !== 'visitada');
  if (toca) return { etapa: 'parada', hacia: { lat: toca.lat, lng: toca.lng } };
  return { etapa: 'destino', hacia: viaje.destino };
}

export function claveContadorRutasMapa(fecha = new Date()): string {
  return `rutas-mapa:${fecha.toISOString().slice(0, 10)}`;
}

/** Aparta una consulta del tope del día en UNA sentencia (una fila por día). */
async function apartar(db: D1Database): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT INTO contadores (clave, n) VALUES (?1, 1)
       ON CONFLICT(clave) DO UPDATE SET n = n + 1 WHERE n < ?2`,
    )
    .bind(claveContadorRutasMapa(), TOPE_RUTAS_MAPA_DIA)
    .run();
  return Number(r.meta?.changes ?? 0) > 0;
}

/** El cuerpo exacto que se manda a Google (lo vigila la prueba): el de cotizar, sin tráfico. */
export const MASCARA_RUTA_MAPA =
  'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline';
export const cuerpoRutaMapa = cuerpoRutas;

/**
 * C-TRAZO-AVISA (26 dic 2026, Richard tras su prueba en Novi; todos los países): cuando el conductor
 * se queda sin la línea por las calles, su app dibuja la recta de respaldo. Eso no puede pasar sin que
 * nadie lo sepa: cada fallo real (Google no responde, la API apagada, sin ruta) suma uno al contador
 * del día, y con `FALLOS_TRAZO_PARA_AVISAR` (que sean al menos uno de cada cinco intentos) la pieza
 * `trazo` de la salud pasa a rojo y el canario
 * avisa al equipo. No cuentan «muy lejos» (no es un fallo) ni el tope del día ni la falta de llave
 * (esos se leen del contador de consultas y de la configuración, sin escribir nada).
 * Presupuesto: una escritura por fallo, en la misma fila del día.
 */
export const FALLOS_TRAZO_PARA_AVISAR = 5;
/**
 * Y además al menos uno de cada cinco intentos del día tiene que haber fallado: unos pocos tiempos
 * agotados sueltos en un día de mucho uso no son una caída, y si Google se recupera la proporción
 * baja sola y la pieza vuelve a verde sin esperar al día siguiente.
 */
export const PARTE_FALLOS_TRAZO_PARA_AVISAR = 5;
const NO_SON_FALLO = new Set(['', 'muy_lejos', 'tope_del_dia', 'sin_llave']);

export function claveContadorFallosTrazo(fecha = new Date()): string {
  return `rutas-mapa-fallos:${fecha.toISOString().slice(0, 10)}`;
}

export async function rutaParaElMapa(
  env: Env,
  db: D1Database,
  desde: Punto,
  hacia: Punto,
  etapa: EtapaRuta,
): Promise<RutaMapa> {
  const r = await calcularRutaParaElMapa(env, db, desde, hacia, etapa);
  if (!NO_SON_FALLO.has(r.motivo)) {
    console.warn('rutas-mapa: el conductor quedó sin línea por las calles', r.motivo);
    await db
      .prepare(
        `INSERT INTO contadores (clave, n) VALUES (?1, 1)
         ON CONFLICT(clave) DO UPDATE SET n = n + 1`,
      )
      .bind(claveContadorFallosTrazo())
      .run()
      .catch((e: unknown) => console.error('rutas-mapa: no se pudo anotar el fallo', e));
  }
  return r;
}

/** Pieza `trazo` de la salud. Solo lee (dos filas por su clave). */
export async function saludTrazo(
  env: Env,
  db: D1Database | undefined,
): Promise<{
  estado: 'ok' | 'estimada' | 'tope' | 'error';
  consultasHoy: number;
  fallosHoy: number;
  tope: number;
}> {
  const leer = async (clave: string) =>
    db
      ? Number(
          (
            await db
              .prepare('SELECT n FROM contadores WHERE clave = ?')
              .bind(clave)
              .first<{ n: number }>()
          )?.n ?? 0,
        )
      : 0;
  const consultasHoy = await leer(claveContadorRutasMapa());
  const fallosHoy = await leer(claveContadorFallosTrazo());
  const estado = !llaveRutas(env)
    ? 'estimada'
    : fallosHoy >= FALLOS_TRAZO_PARA_AVISAR &&
        fallosHoy * PARTE_FALLOS_TRAZO_PARA_AVISAR >= consultasHoy
      ? 'error'
      : consultasHoy >= TOPE_RUTAS_MAPA_DIA
        ? 'tope'
        : 'ok';
  return { estado, consultasHoy, fallosHoy, tope: TOPE_RUTAS_MAPA_DIA };
}

async function calcularRutaParaElMapa(
  env: Env,
  db: D1Database,
  desde: Punto,
  hacia: Punto,
  etapa: EtapaRuta,
): Promise<RutaMapa> {
  const sin = (motivo: string): RutaMapa => ({
    etapa,
    puntos: null,
    distanciaM: null,
    duracionS: null,
    motivo,
  });
  const llave = llaveRutas(env);
  if (!llave) return sin('sin_llave');
  if (distanciaKm(desde, hacia) > DISTANCIA_MAXIMA_KM) return sin('muy_lejos');
  try {
    if (!(await apartar(db))) return sin('tope_del_dia');
  } catch (e) {
    console.error('rutas-mapa: no se pudo leer el contador', e);
    return sin('base');
  }
  let r: Response;
  try {
    r = await fetch(URL_RUTAS, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Goog-Api-Key': llave,
        'X-Goog-FieldMask': MASCARA_RUTA_MAPA,
      },
      body: JSON.stringify(cuerpoRutaMapa(desde, hacia)),
      signal: AbortSignal.timeout(TIEMPO_RUTA_MS),
    });
  } catch (e) {
    const nombre = e instanceof Error ? e.name : '';
    return sin(nombre === 'TimeoutError' || nombre === 'AbortError' ? 'tiempo_agotado' : 'sin_red');
  }
  if (!r.ok) return sin(r.status === 403 ? 'api_no_habilitada' : `google_${r.status}`);
  const d = (await r.json().catch(() => null)) as {
    routes?: {
      distanceMeters?: number;
      duration?: string;
      polyline?: { encodedPolyline?: string };
    }[];
  } | null;
  const ruta = d?.routes?.[0];
  const linea = ruta?.polyline?.encodedPolyline;
  if (!linea) return sin('sin_ruta');
  const texto = ruta?.duration ?? '';
  const s = texto.endsWith('s') ? Number(texto.slice(0, -1)) : NaN;
  const m = Number(ruta?.distanceMeters ?? NaN);
  return {
    etapa,
    puntos: linea,
    distanciaM: Number.isFinite(m) ? Math.round(m) : null,
    duracionS: Number.isFinite(s) ? Math.round(s) : null,
    motivo: '',
  };
}
