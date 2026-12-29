import { LECTURA_VIEJA_MS, sha256Texto } from '@tumbite/compartido';

/** Dos lotes máximos. Al compactar no se vuelve a abrir la parte antigua del recorrido. */
export const MAX_PUNTOS_LOTE = 300;
const MAX_MARCAS = 2 * MAX_PUNTOS_LOTE;

// Una cuenta eliminada no puede recuperar datos por un envío que quedaba pendiente.
export const MARCAS_RETIRADAS = '{"retiradas":true}';

/** Las copias conservan el control de duplicados sin llevar la ubicación temporal del viaje. */
export function filasSinOrigenCierre(tabla: string, filas: Record<string, unknown>[]) {
  if (tabla !== 'viajes') return filas;
  return filas.map((fila) => {
    const registro = fila.recorrido_marcas;
    if (typeof registro !== 'string' || !registro.includes('"origenCierre"')) return fila;
    const marcas: Marcas = JSON.parse(registro);
    delete marcas.origenCierre;
    return { ...fila, recorrido_marcas: JSON.stringify(marcas) };
  });
}

/** La hora límite se comprueba también al leer y escribir. El reloj retira los datos vencidos. */
export async function depurarRecorridosCerrados(db: D1Database) {
  const r = await db
    .prepare(
      `UPDATE viajes SET recorrido_marcas = NULL WHERE rowid IN (
       SELECT rowid FROM viajes
       WHERE estado = 'terminado' AND recorrido_marcas IS NOT NULL AND terminado_en <= datetime('now', '-1 day')
       ORDER BY terminado_en LIMIT 500)`,
    )
    .run();
  return Number(r.meta.changes ?? 0);
}

type Punto = {
  lat: number;
  lng: number;
  enviadaEn?: number;
  edadMs?: number;
  leidaEn?: number;
  instanteGps?: number;
};

/** Una referencia por recogida, sin credenciales ni historial de coordenadas. */
export type PruebaRecogida = { firma: string; instante: number; efectiva: number };

// C-SALTO-TRAS-CORTE. Solo el último punto aceptado del viaje en curso. La firma
// enlaza la sesión y la fila de muestras sin guardar credenciales ni otra posición.
export type RelojSalto = { gps: number; estimada: number; servidor: number; firma: string };

export function relojParaSalto(
  p: Punto,
  ahora: number,
  viaje: string,
  conductor: string,
  sesion: string,
) {
  const { instanteGps: gps, enviadaEn, edadMs } = p;
  if (gps == null || enviadaEn == null || edadMs == null || p.leidaEn != null) return;
  const estimada = enviadaEn - edadMs;
  const servidor = ahora - edadMs;
  // Reloj del celular adelantado unos ms en el banco. Su desfase nunca
  // amplía el intervalo comprobado también con la edad al recibir.
  if (
    edadMs < 0 ||
    edadMs > LECTURA_VIEJA_MS ||
    gps > enviadaEn ||
    Math.abs(enviadaEn - ahora) > 5000 ||
    Math.abs(gps - estimada) > 1000 ||
    ahora - Math.min(gps, estimada) > LECTURA_VIEJA_MS
  )
    return;
  const firma = (id: number, inicio: number) =>
    sha256Texto(JSON.stringify(['salto', viaje, conductor, inicio, sesion, id]));
  return {
    viaje,
    registrar(id: number, inicio: number | null): RelojSalto | undefined {
      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        !inicio ||
        Math.min(gps, estimada, servidor) < inicio
      )
        return;
      return { gps, estimada, servidor, firma: firma(id, inicio) };
    },
    intervalo(id: number, inicio: number | null, registro: string | null) {
      if (!registro || !inicio || Math.min(gps, estimada, servidor) < inicio) return null;
      const anterior = JSON.parse(registro) as RelojSalto;
      if (anterior.firma !== firma(id, inicio)) return null;
      // No conceder segundos de más por un cambio de reloj ni por tiempo en tránsito.
      const ms = Math.min(
        gps - anterior.gps,
        estimada - anterior.estimada,
        servidor - anterior.servidor,
      );
      return Number.isSafeInteger(ms) ? ms : null;
    },
  };
}

export function firmaRecogida(
  viaje: string,
  conductor: string,
  asignacion: number,
  sesion: string,
) {
  return sha256Texto(JSON.stringify(['recogida', viaje, conductor, asignacion, sesion]));
}

type Marcas = {
  recogida?: PruebaRecogida;
  relojSalto?: RelojSalto;
  antesDelGesto?: number;
  hasta: number | null;
  vistas: [number, string][];
  ultimaAceptada?: string;
  // Solo para continuar tras el cierre. Se sustituye en cada avance y se purga al vencer.
  origenCierre?: { lat: number; lng: number };
  avanceTardio?: boolean;
};

// La ficha cambia en cuanto el conductor sigue su camino. En el cierre guardamos una única
// referencia para la cola pendiente, solo si hubo una lectura válida del viaje. Al corregir
// la hora de un cierre sin conexión se descarta cualquier ficha posterior al cierre real.
export const SQL_ORIGEN_AL_CERRAR = `CREATE TRIGGER IF NOT EXISTS viajes_origen_cierre
AFTER UPDATE OF terminado_en ON viajes
WHEN NEW.estado = 'terminado' AND NEW.terminado_en IS NOT NULL
 AND NEW.terminado_en IS NOT OLD.terminado_en AND NEW.iniciado_en IS NOT NULL
 AND CASE WHEN json_valid(NEW.recorrido_marcas)
          THEN json_extract(NEW.recorrido_marcas, '$.ultimaAceptada') END IS NOT NULL
BEGIN
  UPDATE viajes SET recorrido_marcas = json_patch(recorrido_marcas, json_object(
    'origenCierre', json((
      SELECT json_object('lat', round(r.lat, 6), 'lng', round(r.lng, 6))
        FROM operaciones o JOIN repartidores r ON r.usuario_id = o.conductor_id
       WHERE o.id = NEW.operacion_id AND r.lat IS NOT NULL AND r.lng IS NOT NULL
         AND NEW.terminado_en > datetime('now', '-1 day')
         AND r.ubicacion_en BETWEEN NEW.iniciado_en AND NEW.terminado_en
    )))) WHERE operacion_id = NEW.operacion_id;
END`;

/**
 * C-KILOMETROS-UNICOS. En Android la edad monotónica puede diferir 1 ms del reloj del GPS.
 * La hora exacta identifica la captura incluso después de recargar la cola. Solo el formato
 * anterior necesita reconstruirla. Nunca agrupar tiempos próximos: pueden ser muestras distintas.
 * Las huellas no contienen coordenadas. Sin hora de lectura no se inventa
 * una identidad basada solo en el lugar, que descartaría una segunda vuelta legítima.
 */
export function marcaDeRecorrido(id: string, punto: Punto): [number, string] | null {
  const ms =
    punto.instanteGps ??
    (punto.enviadaEn != null && punto.edadMs != null
      ? punto.enviadaEn - punto.edadMs
      : punto.leidaEn);
  if (ms == null || !Number.isSafeInteger(ms)) return null;
  return [ms, sha256Texto(`${id}|${ms}|${punto.lat}|${punto.lng}`).slice(0, 24)];
}

export function lecturasNuevas<T extends Punto>(id: string, registro: string | null, puntos: T[]) {
  const marcas: Marcas = registro ? JSON.parse(registro) : { hasta: null, vistas: [] };
  const vistas = new Set(marcas.vistas.map(([, clave]) => clave));
  const nuevas: T[] = [];
  let ancla: T | null = null;
  for (const p of puntos) {
    const m = marcaDeRecorrido(id, p);
    if (m) {
      if (marcas.hasta != null && m[0] <= marcas.hasta) continue;
      if (vistas.has(m[1])) {
        // [B,C,D] después de [A,B,C] empieza en C solo si fue aceptado. Un salto
        // rechazado también queda marcado para no contarlo, pero jamás es un origen.
        if (!nuevas.length && m[1] === marcas.ultimaAceptada) ancla = p;
        continue;
      }
      vistas.add(m[1]);
      marcas.vistas.push(m);
    }
    nuevas.push(p);
  }
  if (marcas.vistas.length > MAX_MARCAS) {
    marcas.vistas.sort(([a], [b]) => a - b);
    const anteriores = marcas.vistas.splice(0, marcas.vistas.length - MAX_MARCAS);
    marcas.hasta = anteriores.at(-1)![0];
  }
  // La última lectura recibida puede no ser la última válida. La medición elige la referencia
  // después de filtrar saltos. Si rechazó todas las nuevas, se mantiene la referencia previa.
  function registroCon(
    aceptada?: T,
    cerrado = false,
    recogida?: PruebaRecogida,
    relojSalto?: RelojSalto,
  ) {
    if (aceptada || cerrado) {
      if (relojSalto && !cerrado && aceptada && nuevas.includes(aceptada))
        marcas.relojSalto = relojSalto;
      else delete marcas.relojSalto;
    }
    if (recogida) marcas.recogida = recogida;
    else if (aceptada || cerrado) delete marcas.recogida;
    if (aceptada || cerrado || (recogida && recogida.instante >= (marcas.antesDelGesto ?? 0)))
      delete marcas.antesDelGesto;
    if (aceptada && nuevas.includes(aceptada)) {
      const m = marcaDeRecorrido(id, aceptada);
      if (m) marcas.ultimaAceptada = m[1];
      else delete marcas.ultimaAceptada;
      // Un lote posterior puede no repetir la última lectura. La ficha del conductor ya puede
      // corresponder a otro viaje. Solo hace falta un punto de enlace, sin hora ni otros datos.
      if (cerrado) {
        marcas.avanceTardio = true;
        marcas.origenCierre = {
          lat: Number(aceptada.lat.toFixed(6)),
          lng: Number(aceptada.lng.toFixed(6)),
        };
      }
    }
    return marcas.vistas.length || marcas.origenCierre ? JSON.stringify(marcas) : null;
  }
  return {
    ancla,
    origenCierre: marcas.origenCierre,
    avanceTardio: marcas.avanceTardio,
    nuevas,
    registroCon,
  };
}
