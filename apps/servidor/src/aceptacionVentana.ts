import { metrosEntre } from './fichaOperacion';

/**
 * C-UN-VIAJE-UN-CONDUCTOR, regla de Richard (17 dic 2026, Gerencia): un viaje solo lo gana UN conductor,
 * y si dos aceptan casi a la vez no gana a ciegas el que llegó por milisegundos. Se decide en este orden:
 *   1. el que está a MENOS minutos del punto de recogida (pesa más que todo);
 *   2. si llegan igual, el que lleva menos carreras hoy (quien más lo necesita);
 *   3. si siguen empatados, al azar.
 *
 * Cómo (la ficha, docs/investigaciones-rea/2026-12-17-ventana-aceptacion.md): una ventana MUY corta que
 * junta las aceptaciones, como el emparejamiento por lotes de Uber y DiDi. El que pierde recibe al
 * instante «Otro conductor ya tomó este viaje» y su oferta queda «retirada» (no «rechazada» ni
 * «vencida»): no cuenta contra su tasa de aceptación. La aceptación atómica de la base
 * (`aceptarOperacion`, una sentencia con condición + el índice de una sola asignación abierta) sigue
 * siendo la que de verdad entrega el viaje: esta pieza solo decide QUIÉN la intenta primero.
 *
 * Sin competencia no hay espera: si ningún otro conductor tiene la oferta viva, se acepta al instante.
 */

/** Cuánto se juntan las aceptaciones. Lo normal en los grandes es de uno o dos segundos como mucho. */
export const VENTANA_ACEPTACION_MS = 1000;
/** Margen para que la última escritura de la ventana ya esté en la base cuando se lee (reloj y red). */
export const MARGEN_ESCRITURA_MS = 150;
/** Velocidad urbana con la que se pasa de kilómetros a minutos (misma para todos los que compiten). */
export const VELOCIDAD_ETA_KMH = 25;
/** Una ubicación más vieja que esto ya no manda: se usan los kilómetros de la oferta. */
const UBICACION_FRESCA_MIN = 3;
/** El `tipo` de la marca de intento en `eventos_operacion`. */
export const TIPO_INTENTO_ACEPTAR = 'intento_aceptar';

export type Intento = {
  conductorId: string;
  /** Milisegundos (reloj del servidor) en que tocó «Aceptar». */
  ts: number;
  /** Minutos enteros hasta la recogida (hacia arriba, como la hora que se muestra). */
  etaMin: number;
  /** Carreras que lleva hoy. */
  hoy: number;
  /** Desempate al azar, fijado al nacer el intento: todos los pedidos leen el mismo. */
  azar: number;
};

export type Duelo = 'gana' | 'pierde';

export function minutosHastaRecogida(km: number): number {
  if (!Number.isFinite(km) || km < 0) return 9999;
  return Math.max(1, Math.ceil((km * 60) / VELOCIDAD_ETA_KMH));
}

/** Un número entre 0 y 1 repartido parejo, fijo para esa carrera y ese conductor (FNV-1a). */
export function azarDe(operacionId: string, conductorId: string, ts: number): number {
  let h = 0x811c9dc5;
  for (const ch of `${operacionId}|${conductorId}|${ts}|${Math.random()}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h / 0xffffffff;
}

/** El conductor que gana entre los que aceptaron en la ventana: minutos, luego carreras de hoy, luego azar. */
export function elegirGanador(intentos: readonly Intento[]): string | null {
  const orden = [...intentos].sort(
    (a, b) =>
      a.etaMin - b.etaMin ||
      a.hoy - b.hoy ||
      a.azar - b.azar ||
      a.conductorId.localeCompare(b.conductorId),
  );
  return orden[0]?.conductorId ?? null;
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

type Leido = { actor_id: string | null; datos_json: string };

async function leerIntentos(db: D1Database, operacionId: string): Promise<Intento[]> {
  const { results } = await db
    .prepare(
      `SELECT actor_id, datos_json FROM eventos_operacion
        WHERE operacion_id = ? AND tipo = ? AND creado_en >= datetime('now', '-30 seconds')`,
    )
    .bind(operacionId, TIPO_INTENTO_ACEPTAR)
    .all<Leido>();
  const salida: Intento[] = [];
  for (const f of results) {
    try {
      const d = JSON.parse(f.datos_json) as Partial<Intento>;
      if (
        f.actor_id &&
        typeof d.ts === 'number' &&
        typeof d.etaMin === 'number' &&
        typeof d.hoy === 'number' &&
        typeof d.azar === 'number'
      )
        salida.push({
          conductorId: f.actor_id,
          ts: d.ts,
          etaMin: d.etaMin,
          hoy: d.hoy,
          azar: d.azar,
        });
    } catch {
      /* una marca dañada no entra al duelo */
    }
  }
  return salida;
}

/**
 * ¿Este conductor se queda con el viaje o lo ganó otro en la ventana? Solo decide: quien «gana» sigue a la
 * sentencia atómica de `aceptarOperacion`; quien «pierde» recibe «ya lo tomó otro» sin tocar nada.
 */
export async function decidirAceptacion(
  db: D1Database,
  a: { operacionId: string; conductorId: string },
  opciones: { ventanaMs?: number } = {},
): Promise<Duelo> {
  const ventana = opciones.ventanaMs ?? VENTANA_ACEPTACION_MS;
  if (ventana <= 0) return 'gana';
  // Sin competencia no hay espera: nadie más tiene la oferta viva.
  const otros = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM ofertas_operacion
        WHERE operacion_id = ? AND conductor_id <> ? AND estado = 'ofrecida' AND expira_en > datetime('now')`,
    )
    .bind(a.operacionId, a.conductorId)
    .first<{ n: number }>();
  if (!Number(otros?.n ?? 0)) return 'gana';

  const dato = await db
    .prepare(
      `SELECT v.origen_lat, v.origen_lng, r.lat, r.lng,
              (r.ubicacion_en IS NOT NULL AND r.ubicacion_en > datetime('now', ?)) AS fresca,
              (SELECT oo.km FROM ofertas_operacion oo WHERE oo.operacion_id = ?2 AND oo.conductor_id = ?3) AS km_oferta,
              (SELECT COUNT(*) FROM asignaciones_operacion x
                WHERE x.conductor_id = ?3 AND x.inicio >= date('now')
                  AND (x.fin IS NULL OR x.resultado = 'completada')) AS hoy
         FROM viajes v LEFT JOIN repartidores r ON r.usuario_id = ?3 WHERE v.operacion_id = ?2`,
    )
    .bind(`-${UBICACION_FRESCA_MIN} minutes`, a.operacionId, a.conductorId)
    .first<{
      origen_lat: number | null;
      origen_lng: number | null;
      lat: number | null;
      lng: number | null;
      fresca: number;
      km_oferta: number | null;
      hoy: number;
    }>();
  let km = dato?.km_oferta ?? Number.POSITIVE_INFINITY;
  if (
    dato &&
    Number(dato.fresca) === 1 &&
    dato.lat != null &&
    dato.lng != null &&
    dato.origen_lat != null &&
    dato.origen_lng != null
  )
    km =
      metrosEntre(
        { lat: dato.lat, lng: dato.lng },
        { lat: dato.origen_lat, lng: dato.origen_lng },
      ) / 1000;
  const ts = Date.now();
  const yo: Intento = {
    conductorId: a.conductorId,
    ts,
    etaMin: minutosHastaRecogida(km),
    hoy: Number(dato?.hoy ?? 0),
    azar: azarDe(a.operacionId, a.conductorId, ts),
  };
  await db
    .prepare(
      `INSERT OR IGNORE INTO eventos_operacion (operacion_id, tipo, actor_id, actor_rol, idempotencia, datos_json)
       VALUES (?, ?, ?, 'conductor', ?, ?)`,
    )
    .bind(
      a.operacionId,
      TIPO_INTENTO_ACEPTAR,
      a.conductorId,
      `${TIPO_INTENTO_ACEPTAR}:${a.operacionId}:${a.conductorId}:${ts}`,
      JSON.stringify({ ts: yo.ts, etaMin: yo.etaMin, hoy: yo.hoy, azar: yo.azar }),
    )
    .run();
  // La ventana empieza con el primero que tocó dentro de los últimos `ventana` ms antes que yo.
  const primeros = (await leerIntentos(db, a.operacionId)).filter((i) => i.ts >= ts - ventana);
  const t0 = Math.min(ts, ...primeros.map((i) => i.ts));
  await dormir(t0 + ventana + MARGEN_ESCRITURA_MS - Date.now());
  const enVentana = (await leerIntentos(db, a.operacionId)).filter(
    (i) => i.ts >= t0 && i.ts <= t0 + ventana,
  );
  // Si llegué después de cerrada la ventana, no entro al duelo: va directo a la sentencia atómica.
  if (!enVentana.some((i) => i.conductorId === a.conductorId && i.ts === ts)) return 'gana';
  return elegirGanador(enVentana) === a.conductorId ? 'gana' : 'pierde';
}
