import { sinAcentos, zonaDeFabrica } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import { heredarResponsablesPanico } from './panicoZona';

/**
 * C-ZONA-SE-ABRE-SOLA (6 dic 2026, Richard: «donde quiera que haya una moto, ya tiene que encenderse»).
 *
 * Cuando un repartidor trabaja en un lugar que no tiene zona creada, la ciudad quedaba apagada para
 * siempre: los clientes de la campana veian «el servicio no esta disponible» y nadie lo notaba, porque
 * esa ciudad tampoco aparecia en la lista del panel.
 *
 * Esta pieza, al abrir la lista de Ciudades y al aprobar un repartidor, busca las ciudades donde hay
 * repartidores y no hay zona, y crea la zona con el nombre y las coordenadas que ellos ya dieron, con
 * la moneda y la hora de su pais, encendida. Los precios se copian de la ciudad mas cercana del mismo
 * pais (el equipo los ajusta despues); sin precios, la ciudad no ofreceria el servicio.
 */
export const RADIO_ZONA_AUTOMATICA_KM = 12;

export type ZonaCreada = { id: string; nombre: string; conductores: number };

type Grupo = {
  pais: string;
  ciudad: string;
  estado: string | null;
  municipio: string | null;
  lat: number;
  lng: number;
  conductores: number;
};

const idDeZona = (pais: string, ciudad: string) =>
  (
    pais.toUpperCase() +
    '-' +
    sinAcentos(ciudad)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
  ).slice(0, 60);

/** La ciudad mas cercana del mismo pais que ya tiene precios (para copiarselos). */
async function zonaConPreciosCerca(
  db: D1Database,
  pais: string,
  excepto: string,
  lat: number,
  lng: number,
): Promise<string | null> {
  const f = await db
    .prepare(
      'SELECT z.id FROM zonas z ' +
        'WHERE upper(z.pais) = ? AND z.activa = 1 AND z.id <> ? ' +
        'AND EXISTS (SELECT 1 FROM tarifas_viaje t WHERE t.zona_id = z.id) ' +
        'ORDER BY (z.lat - ?) * (z.lat - ?) + (z.lng - ?) * (z.lng - ?) LIMIT 1',
    )
    .bind(pais, excepto, lat, lat, lng, lng)
    .first<{ id: string }>();
  return f?.id ?? null;
}

/** Copia los precios y los servicios de una zona a otra. Si no hay fuente, no copia nada. */
async function copiarPrecios(db: D1Database, nueva: string, fuente: string) {
  const tarifas = await db
    .prepare('SELECT * FROM tarifas_viaje WHERE zona_id = ?')
    .bind(fuente)
    .all<Record<string, unknown>>();
  for (const fila of tarifas.results ?? []) {
    // Se arma con las entradas tal cual (sin leer por nombre): nada de accesos dinamicos.
    const entradas = Object.entries(fila).filter(([c]) => c !== 'id' && c !== 'zona_id');
    const cols = entradas.map(([c]) => c);
    await db
      .prepare(
        'INSERT INTO tarifas_viaje (id, zona_id, ' +
          cols.join(', ') +
          ') VALUES (?, ?, ' +
          cols.map(() => '?').join(', ') +
          ')',
      )
      .bind(nuevoId(), nueva, ...entradas.map(([, v]) => v as string | number | null))
      .run();
  }
  const servicios = await db
    .prepare("SELECT servicio_id FROM servicios_zona WHERE zona_id = ? AND estado = 'disponible'")
    .bind(fuente)
    .all<{ servicio_id: string }>();
  for (const s of servicios.results ?? [])
    await db
      .prepare(
        "INSERT OR IGNORE INTO servicios_zona (servicio_id, zona_id, estado) VALUES (?, ?, 'disponible')",
      )
      .bind(s.servicio_id, nueva)
      .run();
}

/** Pone a los repartidores de esa ciudad en la zona (sin tocar a quien ya tiene una zona valida). */
async function asignarConductores(db: D1Database, pais: string, ciudad: string, zonaId: string) {
  await db
    .prepare(
      'UPDATE usuarios SET zona_id = ? ' +
        "WHERE rol = 'repartidor' AND activo = 1 " +
        'AND upper(lugar_pais) = ? AND lower(trim(lugar_ciudad)) = ? ' +
        'AND NOT EXISTS (SELECT 1 FROM zonas z WHERE z.id = usuarios.zona_id)',
    )
    .bind(zonaId, pais, ciudad.trim().toLowerCase())
    .run();
}

/** Crea y enciende una zona por cada ciudad con repartidores y sin zona. Idempotente. */
export async function abrirZonasDeConductores(db: D1Database): Promise<{ creadas: ZonaCreada[] }> {
  const { results } = await db
    .prepare(
      'SELECT upper(u.lugar_pais) AS pais, trim(u.lugar_ciudad) AS ciudad, ' +
        'u.lugar_estado AS estado, u.lugar_municipio AS municipio, ' +
        'avg(u.lugar_lat) AS lat, avg(u.lugar_lng) AS lng, count(*) AS conductores ' +
        'FROM usuarios u ' +
        "WHERE u.rol = 'repartidor' AND u.activo = 1 AND coalesce(u.es_prueba, 0) = 0 " +
        "AND u.lugar_ciudad IS NOT NULL AND trim(u.lugar_ciudad) <> '' " +
        "AND u.lugar_pais IS NOT NULL AND trim(u.lugar_pais) <> '' " +
        'AND u.lugar_lat IS NOT NULL AND u.lugar_lng IS NOT NULL ' +
        'AND NOT EXISTS (SELECT 1 FROM zonas z WHERE z.id = u.zona_id) ' +
        'GROUP BY lower(trim(u.lugar_ciudad)), upper(u.lugar_pais)',
    )
    .all<Grupo>();
  const creadas: ZonaCreada[] = [];
  for (const g of results ?? []) {
    const pais = String(g.pais).toUpperCase();
    const ciudad = String(g.ciudad);
    if (!/^[A-Z]{2}$/.test(pais) || !ciudad) continue;
    const ya = await db
      .prepare('SELECT id FROM zonas WHERE upper(pais) = ? AND lower(trim(nombre)) = ?')
      .bind(pais, ciudad.toLowerCase())
      .first<{ id: string }>();
    if (ya) {
      await asignarConductores(db, pais, ciudad, ya.id);
      continue;
    }
    let id = idDeZona(pais, ciudad);
    const tomado = await db.prepare('SELECT id FROM zonas WHERE id = ?').bind(id).first();
    if (tomado) id = id + '-' + String(Date.now()).slice(-4);
    const { moneda, zonaHoraria } = zonaDeFabrica(pais);
    const lat = Number(g.lat);
    const lng = Number(g.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    await db
      .prepare(
        'INSERT OR IGNORE INTO zonas ' +
          '(id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma) ' +
          'VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .bind(
        id,
        ciudad,
        pais,
        moneda,
        zonaHoraria,
        lat,
        lng,
        RADIO_ZONA_AUTOMATICA_KM,
        String(g.estado ?? '').toUpperCase(),
        'es',
      )
      .run();
    const fuente = await zonaConPreciosCerca(db, pais, id, lat, lng);
    if (fuente) await copiarPrecios(db, id, fuente);
    await asignarConductores(db, pais, ciudad, id);
    creadas.push({ id, nombre: ciudad, conductores: Number(g.conductores ?? 0) });
  }
  // C-PANICO-ANTES-DE-ACTIVAR: una ciudad que se abre sola con conductores no queda sin responsable de
  // pánico: se copia el de la ciudad más cercana del mismo país (el panel pide confirmarlo).
  if (creadas.length) await heredarResponsablesPanico(db);
  return { creadas };
}
