import {
  CARROCERIAS_CAMION,
  type CiudadConCamiones,
  type ConfigCamiones,
  PAISES_CAMIONES,
  type TipoDeCamion,
  distanciaKm,
  estadoDeCiudad,
} from '@tumbite/compartido';
import { SQL_CONECTADO_REAL } from '../conectadosReales';
import { esZonaDePrueba } from '../territorio';
import { sqlCamionALaVista, sqlMismoLado } from './lados';
import {
  type Idioma,
  SQL_CAPACIDAD_KG,
  type Zona,
  abiertoEn,
  jsonDeTipo,
  sqlSinBloqueo,
} from './comun';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. A qué camiones les llega una carga (plano, sección 8). Tres
 * anillos, todos a la vez y siempre con el filtro de kilos:
 *
 * 1. Los de la ciudad donde se recoge.
 * 2. Los que están cerca de la recogida (el radio es de Configuración): el conectado cuenta por su
 *    ubicación de ahora; el desconectado, por el centro de su ciudad.
 * 3. Los de la ciudad de destino, a los que ese flete les sirve de regreso (con su interruptor).
 *
 * Un camión que cae en dos sale una vez. Nunca fuera de los países del servicio, y las ciudades
 * internas de pruebas no se mezclan con las reales (una prueba no le suena a un camión de verdad).
 */
const LISTA = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');
const TOPE_AVISOS_POR_CARGA = 120;
const KM_POR_GRADO = 111;

export type Punto = { lat: number; lng: number };
export type Ciudad = Punto & { id: string; nombre: string; pais: string; radioKm: number };

export type DondeVa = {
  recogida: Punto | null;
  zonaEntregaId: string | null;
};

/** El estado de la ciudad, o vacío si su código no lo dice (VE-CARACAS): nunca «Sin estado». */
export const estadoSiSeSabe = (z: Parameters<typeof estadoDeCiudad>[0], idioma: Idioma): string => {
  const { clave, nombre } = estadoDeCiudad(z, idioma);
  return clave.endsWith('-') ? '' : nombre;
};

export const puntoDe = (lat?: number | null, lng?: number | null): Punto | null =>
  lat == null || lng == null ? null : { lat, lng };

/** Las ciudades del servicio del mismo mundo (reales o internas de pruebas) que `zona`. */
export async function ciudadesComo(db: D1Database, zona: { nombre: string }): Promise<Ciudad[]> {
  const { results } = await db
    .prepare(
      `SELECT id, nombre, pais, lat, lng, radio_km AS radioKm FROM zonas
        WHERE activa = 1 AND pais IN (${PAISES_CAMIONES.map(() => '?').join(', ')}) ORDER BY id LIMIT 500`,
    )
    .bind(...PAISES_CAMIONES)
    .all<Ciudad>();
  return results.filter((z) => esZonaDePrueba(z.nombre) === esZonaDePrueba(zona.nombre));
}

const masCercana = (ciudades: Ciudad[], punto: Punto, hasta: (z: Ciudad) => number) =>
  ciudades
    .map((z) => ({ z, km: distanciaKm(punto, z) }))
    .filter(({ z, km }) => km <= hasta(z))
    .sort((a, b) => a.km - b.km)[0]?.z ?? null;

/**
 * La ciudad manda: si el punto de recogida cae fuera de la ciudad que mandó la app y dentro de otra
 * nuestra, la carga es de esa otra. Dentro de la suya, o lejos de todas, no se corrige nada.
 */
export function ciudadCorrecta(ciudades: Ciudad[], zona: Zona, recogida: Punto | null) {
  const suya = ciudades.find((z) => z.id === zona.id);
  if (!recogida || !suya || distanciaKm(recogida, suya) <= suya.radioKm) return null;
  return masCercana(ciudades, recogida, (z) => z.radioKm);
}

/** La ciudad de entrega más cercana al punto de destino, si hay una dentro del radio. */
export const ciudadDeEntrega = (ciudades: Ciudad[], entrega: Punto | null, cfg: ConfigCamiones) =>
  entrega ? masCercana(ciudades, entrega, (z) => Math.max(z.radioKm, cfg.radioCercaKm)) : null;

export type Destino = {
  id: string;
  telefono: string | null;
  correo: string;
  correoConfirmado: number;
  idioma: string;
  conectado: number;
  smsHoy: number;
  /** Su base es la ciudad de recogida (si no, le llega por cercano o por el destino). */
  deLaCiudad: number;
};

/** Los conductores a los que hay que avisarles esa carga, cada uno una sola vez. */
export async function destinos(
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  carga: {
    id: string;
    clienteId: string;
    pesoKg: number | null;
    tipoCamion?: TipoDeCamion | null;
    camionId: string | null;
    va: DondeVa;
  },
): Promise<Destino[]> {
  const punto = carga.va.recogida ?? { lat: zona.lat, lng: zona.lng };
  const ciudades = await ciudadesComo(db, zona);
  const cerca = ciudades
    .filter((z) => z.id !== zona.id && distanciaKm(punto, z) <= cfg.radioCercaKm)
    .map((z) => z.id);
  const destino = cfg.avisarDestino ? (carga.va.zonaEntregaId ?? '') : '';
  // La caja que contiene el radio: la base descarta con ella y el círculo exacto se mira después.
  const dLat = cfg.radioCercaKm / KM_POR_GRADO;
  const dLng = dLat / Math.max(0.2, Math.cos((punto.lat * Math.PI) / 180));
  const { results } = await db
    .prepare(
      `SELECT u.id, u.telefono, u.correo, (u.correo_confirmado_en IS NOT NULL) AS correoConfirmado, u.idioma,
              (CASE WHEN ${SQL_CONECTADO_REAL} THEN 1 ELSE 0 END) AS conectado, d.lat, d.lng,
              (d.zona_id = ?1 OR d.zona_id = ?7) AS porBase, (d.zona_id = ?1) AS deLaCiudad,
              (SELECT COUNT(*) FROM camiones_avisos s WHERE s.conductor_id = u.id AND s.canal = 'sms'
                  AND s.creado_en > datetime('now', '-1 day')) AS smsHoy
         FROM vehiculos v
         JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
         JOIN repartidores d ON d.usuario_id = u.id
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
         LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.tipo = 'carro' AND v.estado = 'aprobado' AND v.carroceria IN (${LISTA})
          AND COALESCE(f.visible, 1) = 1 AND u.id != ?4
          AND d.zona_id IN (SELECT value FROM json_each(?5))
          AND (?3 IS NULL OR ${SQL_CAPACIDAD_KG} >= ?3)
          AND (?2 != '' OR ?13 IS NULL OR v.carroceria IN (SELECT value FROM json_each(?13)))
          AND ${sqlSinBloqueo('u.id', '?4')} AND ${sqlMismoLado('?1', 'u.id')}
          AND NOT EXISTS (SELECT 1 FROM camiones_respuestas n WHERE n.carga_id = ?8
                            AND n.conductor_id = u.id AND n.estado = 'no_interesa')
          AND CASE WHEN ?2 != '' THEN v.id = ?2 ELSE (d.zona_id = ?1 OR d.zona_id = ?7
            OR (${SQL_CONECTADO_REAL} AND d.lat BETWEEN ?9 AND ?10 AND d.lng BETWEEN ?11 AND ?12)
            OR (NOT (${SQL_CONECTADO_REAL}) AND d.zona_id IN (SELECT value FROM json_each(?6)))) END
        GROUP BY u.id ORDER BY (d.zona_id = ?1) DESC, conectado DESC, smsHoy LIMIT ${TOPE_AVISOS_POR_CARGA}`,
    )
    .bind(
      zona.id,
      carga.camionId ?? '',
      carga.pesoKg,
      carga.clienteId,
      JSON.stringify(ciudades.map((z) => z.id)),
      JSON.stringify(cerca),
      destino,
      carga.id,
      punto.lat - dLat,
      punto.lat + dLat,
      punto.lng - dLng,
      punto.lng + dLng,
      jsonDeTipo(carga.tipoCamion),
    )
    .all<Destino & Punto & { porBase: number }>();
  const lista = results.filter(
    (d) => carga.camionId || d.porBase || !d.conectado || distanciaKm(punto, d) <= cfg.radioCercaKm,
  );
  // Abierto para todos: se avisa a todos. En pruebas, solo a quien ya lo tiene abierto.
  if (await abiertoEn(db, zona.id, null)) return lista;
  const abiertos: Destino[] = [];
  for (const d of lista) if (await abiertoEn(db, zona.id, d.id)) abiertos.push(d);
  return abiertos;
}

/** Cuántos camiones aprobados y a la vista hay con base en cada ciudad (que puedan con ese peso). */
export async function camionesPorCiudad(
  db: D1Database,
  yo: string | null,
  pesoKg: number | null = null,
  tipo: TipoDeCamion | null = null,
): Promise<Map<string, number>> {
  const { results } = await db
    .prepare(
      `SELECT d.zona_id AS zonaId, COUNT(*) AS n
         FROM vehiculos v
         JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
         JOIN repartidores d ON d.usuario_id = u.id
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
         LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.tipo = 'carro' AND v.estado = 'aprobado' AND v.carroceria IN (${LISTA})
          AND COALESCE(f.visible, 1) = 1 AND ${sqlSinBloqueo('u.id', '?1')}
          AND ${sqlCamionALaVista('d.zona_id', 'u.id', '?1')}
          AND (?2 IS NULL OR ${SQL_CAPACIDAD_KG} >= ?2)
          AND (?3 IS NULL OR v.carroceria IN (SELECT value FROM json_each(?3)))
        GROUP BY d.zona_id`,
    )
    .bind(yo ?? '', pesoKg, jsonDeTipo(tipo))
    .all<{ zonaId: string; n: number }>();
  return new Map(results.map((r) => [r.zonaId, Number(r.n)]));
}

const TOPE_CERCANAS = 5;

/** Para la carga que no le llegó a ningún camión: las ciudades abiertas más cercanas que sí tienen. */
export async function ciudadesCercanas(
  db: D1Database,
  zona: Zona,
  recogida: Punto | null,
  pesoKg: number | null,
  yo: string,
  idioma: Idioma,
  tipo: TipoDeCamion | null = null,
): Promise<CiudadConCamiones[]> {
  const [ciudades, cuantos] = await Promise.all([
    ciudadesComo(db, zona),
    camionesPorCiudad(db, yo, pesoKg, tipo),
  ]);
  const punto = recogida ?? { lat: zona.lat, lng: zona.lng };
  const candidatas = ciudades
    .filter((z) => z.id !== zona.id && cuantos.has(z.id))
    .sort((a, b) => distanciaKm(punto, a) - distanciaKm(punto, b));
  const salida: CiudadConCamiones[] = [];
  for (const z of candidatas) {
    if (salida.length >= TOPE_CERCANAS) break;
    if (!(await abiertoEn(db, z.id, yo))) continue;
    salida.push({
      zonaId: z.id,
      nombre: z.nombre,
      estado: estadoSiSeSabe(z, idioma),
      camiones: cuantos.get(z.id) ?? 0,
    });
  }
  return salida;
}
