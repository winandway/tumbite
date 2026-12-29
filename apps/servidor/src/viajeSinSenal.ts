import { alerta } from './regalosDivoox';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard, todos los países y todos los servicios con
 * conductor: Moto, Carro, Envíos y Camiones). El conductor nunca queda atrapado por falta de internet:
 * la app guarda cada paso con la lectura del GPS de ese momento y lo manda cuando vuelve la señal.
 * Aquí el servidor decide si un paso llegó «guardado sin conexión» y con qué lectura se valida.
 *
 * Contra el fraude: la lectura lleva hora y precisión; solo vale si se tomó cerca del momento del
 * paso; la demora se mide con el reloj del teléfono contra sí mismo (un reloj mal puesto no la
 * cambia); la hora real del paso nunca queda antes del paso anterior; y todo paso sin conexión queda
 * en `pasos_sin_senal` y en las alertas del equipo, que es la revisión que ya existe.
 */

/** Desde esta demora entre deslizar y llegar al servidor, el paso cuenta como guardado sin conexión. */
export const DEMORA_SIN_SENAL_S = 60;
/** Tope de la demora que se reconoce (un paso más viejo se acepta, pero su hora no retrocede más). */
export const DEMORA_MAXIMA_S = 24 * 3600;
/** La lectura tiene que ser de estos segundos alrededor del momento del paso. */
export const LECTURA_CERCA_DEL_PASO_S = 300;

export type CalidadLectura = 'ok' | 'sin_lectura' | 'lectura_vieja' | 'simulada';

export type PasoSinSenal = {
  /** Segundos entre que el conductor deslizó y que el paso llegó. */
  demoraS: number;
  /** La lectura guardada, si sirve para validar (null: se trata como «sin ubicación»). */
  lectura: { lat: number; lng: number; precision_m: number | null } | null;
  calidad: CalidadLectura;
};

const numero = (x: unknown): number | null =>
  typeof x === 'number' && Number.isFinite(x) ? x : null;

/**
 * Lee el campo `sinSenal` del cuerpo. Devuelve null si el paso NO fue guardado sin conexión (no trae
 * el campo, viene mal formado o llegó enseguida): ahí valen las reglas de siempre, con la ubicación
 * que el servidor tiene del conductor.
 */
export function leerPasoSinSenal(
  cuerpo: unknown,
  minimoS = DEMORA_SIN_SENAL_S,
  ventanaS = LECTURA_CERCA_DEL_PASO_S,
): PasoSinSenal | null {
  const s = (cuerpo as { sinSenal?: unknown } | null)?.sinSenal as
    { lectura?: unknown; hechoEn?: unknown; enviadoEn?: unknown } | null | undefined;
  if (!s || typeof s !== 'object') return null;
  const hechoEn = numero(s.hechoEn);
  const enviadoEn = numero(s.enviadoEn);
  if (hechoEn == null || enviadoEn == null) return null;
  const demoraS = Math.round((enviadoEn - hechoEn) / 1000);
  if (demoraS < minimoS) return null;
  const l = s.lectura as
    | { lat?: unknown; lng?: unknown; precisionM?: unknown; tomadaEn?: unknown; simulada?: unknown }
    | null
    | undefined;
  const lat = numero(l?.lat);
  const lng = numero(l?.lng);
  const tomadaEn = numero(l?.tomadaEn);
  const demora = Math.min(demoraS, DEMORA_MAXIMA_S);
  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return { demoraS: demora, lectura: null, calidad: 'sin_lectura' };
  if (l?.simulada === true) return { demoraS: demora, lectura: null, calidad: 'simulada' };
  if (tomadaEn == null || Math.abs(tomadaEn - hechoEn) > ventanaS * 1000)
    return { demoraS: demora, lectura: null, calidad: 'lectura_vieja' };
  const precision = numero(l?.precisionM);
  return {
    demoraS: demora,
    lectura: { lat, lng, precision_m: precision != null && precision >= 0 ? precision : null },
    calidad: 'ok',
  };
}

const COLUMNA_HORA = new Map([
  ['llegue', { columna: 'llego_en', piso: 'asignado_en' }],
  ['iniciar', { columna: 'iniciado_en', piso: 'COALESCE(llego_en, asignado_en)' }],
  ['terminar', { columna: 'terminado_en', piso: 'iniciado_en' }],
  ['no-se-presento', { columna: 'terminado_en', piso: 'llego_en' }],
]);

/**
 * Pone la hora REAL del paso (cuando el conductor deslizó), no la de cuando volvió la señal: la
 * espera y la duración del viaje salen de estas horas. Nunca queda antes del paso anterior.
 */
export async function ponerHoraReal(
  db: D1Database,
  id: string,
  paso: string,
  demoraS: number,
  limite?: { conductorId: string; corteEsperaS: number },
) {
  const h = COLUMNA_HORA.get(paso);
  if (!h) return;
  const cambio = db
    .prepare(
      `UPDATE viajes SET ${h.columna} = MAX(datetime('now', ?2), COALESCE(${h.piso}, datetime('now', ?2)))
        WHERE operacion_id = ?1`,
    )
    .bind(id, `-${Math.max(0, Math.round(demoraS))} seconds`);
  if (paso === 'iniciar' && limite) {
    // En el inicio protegido la hora del viaje se ajusta como siempre. La espera
    // no puede incluir el tiempo de escritura ni una señal posterior al gesto.
    const suspender = db
      .prepare(
        `UPDATE proteccion_llegada SET desde_gps=(
      SELECT CASE WHEN ultimo_gps>?1 THEN unixepoch(v.iniciado_en)
        ELSE MAX(COALESCE(desde_gps,0),unixepoch(COALESCE(l.en_punto_en,v.llego_en)))
          + MAX(0,unixepoch(v.iniciado_en)-?1) END
      FROM viajes v JOIN llegadas_viaje l ON l.operacion_id=v.operacion_id WHERE v.operacion_id=?2)
      WHERE changes()=1 AND operacion_id=?2 AND conductor_id=?3 AND ultimo_gps IS NOT NULL
        AND EXISTS(SELECT 1 FROM viajes v WHERE v.operacion_id=?2 AND v.estado='en_curso'
          AND v.asignado_en=proteccion_llegada.asignado_en AND unixepoch(v.iniciado_en)>?1)`,
      )
      .bind(limite.corteEsperaS, id, limite.conductorId);
    await db.batch([cambio, suspender]);
  } else await cambio.run();
}

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026): el disparador de la base anota cada paso con la ubicación
 * que el servidor tenía en ese momento (ninguna, si el conductor estaba sin internet) y con la hora en
 * que llegó. El paso guardado sin conexión corrige su renglón con la lectura y la hora en que tocó.
 */
export async function anotarPasoSinSenalEnHistorial(
  db: D1Database,
  operacionId: string,
  clave: string,
  s: PasoSinSenal,
) {
  await db
    .prepare(
      `UPDATE eventos_operacion
          SET datos_json = json_set(COALESCE(datos_json, '{}'),
                '$.lat', COALESCE(?3, json_extract(datos_json, '$.lat')),
                '$.lng', COALESCE(?4, json_extract(datos_json, '$.lng')),
                '$.hecho_en', datetime('now', ?5), '$.sin_senal_s', ?6, '$.lectura', ?7)
        WHERE operacion_id = ?1 AND idempotencia = ?2 AND tipo = 'transicion'`,
    )
    .bind(
      operacionId,
      clave,
      s.lectura?.lat ?? null,
      s.lectura?.lng ?? null,
      `-${Math.max(0, Math.round(s.demoraS))} seconds`,
      Math.round(s.demoraS),
      s.calidad,
    )
    .run();
}

/** La duración real del viaje: de la hora real del inicio a la hora real del final. */
export async function ponerDuracionReal(db: D1Database, operacionId: string) {
  await db
    .prepare(
      `UPDATE viajes
          SET duracion_s_real = MAX(0, CAST(ROUND((julianday(terminado_en) - julianday(iniciado_en)) * 86400) AS INTEGER))
        WHERE operacion_id = ?1 AND estado = 'terminado'
          AND iniciado_en IS NOT NULL AND terminado_en IS NOT NULL`,
    )
    .bind(operacionId)
    .run();
}

const TEXTO_CALIDAD = new Map<CalidadLectura, string>([
  ['ok', 'con lectura guardada'],
  ['sin_lectura', 'sin lectura del GPS'],
  ['lectura_vieja', 'con una lectura que no es del momento del paso'],
  ['simulada', 'con una ubicación simulada en el teléfono'],
]);

/** Deja el paso sin conexión guardado y en las alertas del equipo (nunca frena el paso). */
export async function registrarPasoSinSenal(
  db: D1Database,
  p: {
    operacionId: string;
    conductorId: string;
    paso: string;
    sinSenal: PasoSinSenal;
    /** Metros de la lectura al punto que toca (recogida o destino); null sin lectura. */
    distanciaM: number | null;
  },
) {
  const { sinSenal: s } = p;
  await db
    .prepare(
      `INSERT INTO pasos_sin_senal (operacion_id, conductor_id, paso, lat, lng, precision_m, distancia_m, demora_s, calidad)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      p.operacionId,
      p.conductorId,
      p.paso,
      s.lectura?.lat ?? null,
      s.lectura?.lng ?? null,
      s.lectura?.precision_m == null ? null : Math.round(s.lectura.precision_m),
      p.distanciaM == null ? null : Math.round(p.distanciaM),
      s.demoraS,
      s.calidad,
    )
    .run();
  const minutos = Math.max(1, Math.round(s.demoraS / 60));
  await alerta(db, {
    tipo: 'paso_sin_senal',
    operacionId: p.operacionId,
    conductorId: p.conductorId,
    detalle: `Paso «${p.paso}» guardado sin conexión ${TEXTO_CALIDAD.get(s.calidad) ?? s.calidad}${
      p.distanciaM != null ? ` (a ${Math.round(p.distanciaM)} m del punto)` : ''
    }; llegó ${minutos} min después.`,
  });
}
