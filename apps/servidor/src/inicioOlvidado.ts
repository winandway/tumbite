import {
  type Muestra,
  RECORDATORIO_INICIO,
  VIGILANCIA_NUEVA,
  lecturaPrecisa,
  llegoALaRecogida,
  metrosSinIniciar,
  vigilarInicio,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { primerNombre } from './viajeTercero';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, orden de Richard) — todos los países, viajes de
 * pasajeros. El conductor marcó «Llegué», el pasajero subió y se fueron sin «Iniciar viaje»:
 *  - a los 500 m del punto donde marcó «Llegué» queda UNA alerta para el equipo
 *    (`rodando_sin_iniciar`) y UN aviso para el pasajero. El viaje nunca se inicia solo.
 *  - si inicia tarde, cobra lo acordado: haber marcado «Llegué» en la recogida es la prueba (la mide
 *    el servidor, no la app) de que salió desde ahí.
 */

/** ¿El conductor marcó «Llegué» en la recogida? Entonces, iniciar lejos es iniciar tarde. */
export async function llegueEnLaRecogida(db: D1Database, id: string): Promise<boolean> {
  const l = await db
    .prepare('SELECT distancia_m, precision_m FROM llegadas_viaje WHERE operacion_id = ?')
    .bind(id)
    .first<{ distancia_m: number | null; precision_m: number | null }>();
  return l != null && llegoALaRecogida({ distanciaM: l.distancia_m, precisionM: l.precision_m });
}

export const NOTA_INICIO_TARDE =
  'inicio tarde: marcó «Llegué» en la recogida y salió sin iniciar; sigue el precio acordado';

/** Lo que Driver necesita para su pantalla «Viaje sin iniciar»: dónde se marcó «Llegué». */
export async function llegadaParaDriver(db: D1Database, id: string) {
  const l = await db
    .prepare('SELECT lat, lng, lejos, en_punto_en FROM llegadas_viaje WHERE operacion_id = ?')
    .bind(id)
    .first<{ lat: number | null; lng: number | null; lejos: number; en_punto_en: string | null }>();
  return l
    ? { lat: l.lat, lng: l.lng, lejos: Number(l.lejos) === 1, enPunto: l.en_punto_en != null }
    : null;
}

type FilaSinIniciar = {
  id: string;
  cliente_id: string;
  persona: string | null;
  origen_lat: number | null;
  origen_lng: number | null;
  lat: number;
  lng: number;
  en_punto_en: string | null;
};

/**
 * Con cada ubicación de un conductor con trabajo. Solo lee; escribe una vez por viaje, y solo si ya
 * se alejó 500 m sin iniciar (presupuesto de escrituras de la nube). Exige lo mismo que el teléfono (la
 * misma regla, `vigilarInicio`): dos lecturas seguidas rodando a velocidad de vehículo. Un salto del GPS
 * no molesta a nadie.
 */
export async function vigilarViajeSinIniciar(
  env: Env,
  db: D1Database,
  conductorId: string,
  d: { lat: number; lng: number; precision?: number | null },
  /** Las lecturas de los últimos dos minutos, de la más nueva (esta) a la más vieja. */
  muestras: Muestra[],
): Promise<void> {
  if (!lecturaPrecisa(d.precision)) return;
  const f = await db
    .prepare(
      `SELECT o.id, o.cliente_id, COALESCE(v.pasajero_nombre, v.menor_nombre) AS persona,
              v.origen_lat, v.origen_lng, l.lat, l.lng, l.en_punto_en
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN llegadas_viaje l ON l.operacion_id = o.id
        WHERE o.conductor_id = ? AND o.estado_general IN ('asignada', 'en_curso')
          AND o.tipo_operacion = 'viaje_pasajero' AND v.estado = 'conductor_llego'
          AND l.lat IS NOT NULL AND l.lng IS NOT NULL LIMIT 1`,
    )
    .bind(conductorId)
    .first<FilaSinIniciar>();
  if (!f) return;
  const ancla = {
    llegada: { lat: f.lat, lng: f.lng },
    recogida:
      f.origen_lat != null && f.origen_lng != null
        ? { lat: f.origen_lat, lng: f.origen_lng }
        : null,
  };
  const pasoPorRecogida = f.en_punto_en != null;
  const metros = metrosSinIniciar(d, { ...ancla, pasoPorRecogida });
  if (metros < RECORDATORIO_INICIO.metrosAlerta) return;
  const vigilancia = [...muestras]
    .reverse()
    .reduce((v, l) => vigilarInicio(v, l, ancla).vigilancia, {
      ...VIGILANCIA_NUEVA,
      pasoPorRecogida,
    });
  if (vigilancia.seguidas < RECORDATORIO_INICIO.lecturasSeguidas) return;
  // Una sola sentencia: dos lecturas a la vez no dejan dos alertas ni dos avisos.
  const r = await db
    .prepare(
      `INSERT INTO alertas_regalo (id, tipo, operacion_id, cliente_id, conductor_id, detalle)
       SELECT ?1, 'rodando_sin_iniciar', ?2, ?3, ?4, ?5
        WHERE NOT EXISTS (SELECT 1 FROM alertas_regalo
                           WHERE conductor_id = ?4 AND operacion_id = ?2
                             AND tipo = 'rodando_sin_iniciar')`,
    )
    .bind(
      nuevoId(),
      f.id,
      f.cliente_id,
      conductorId,
      `El conductor marcó «Llegué» y va rodando sin iniciar el viaje (a ${metros} m). Driver se lo recuerda y le avisamos al pasajero.`,
    )
    .run();
  if (!r.meta.changes) return;
  const persona = primerNombre(f.persona);
  await notificar(env, db, { id: f.cliente_id, app: 'cliente' }, (i) => ({
    ...textoSinIniciar(i, persona),
    datos: { tipo: 'viaje', viajeId: f.id, paso: 'sin_iniciar' },
  }));
}

function textoSinIniciar(i: 'es' | 'en', persona: string) {
  if (i === 'en')
    return persona
      ? {
          titulo: `Is ${persona} in the vehicle?`,
          cuerpo: `The driver is moving and the ride hasn’t started. If ${persona} is already on board, ask the driver to tap “Start ride”.`,
        }
      : {
          titulo: 'Are you in the vehicle?',
          cuerpo:
            'Your driver is moving and the ride hasn’t started. If you’re on board, remind them to start it. If not, message them from the ride.',
        };
  return persona
    ? {
        titulo: `¿${persona} ya va en el vehículo?`,
        cuerpo: `El conductor se está moviendo y el viaje no ha empezado. Si ${persona} ya va con él, pídele que toque «Iniciar viaje».`,
      }
    : {
        titulo: '¿Ya vas en el vehículo?',
        cuerpo:
          'Tu conductor se está moviendo y el viaje no ha empezado. Si ya vas con él, recuérdale que lo inicie. Si no, escríbele desde el viaje.',
      };
}
