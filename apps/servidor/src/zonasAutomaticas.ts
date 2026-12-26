import { PAISES_PASAJEROS_POR_ESTADO } from './pasajerosPais';
import {
  distanciaKm,
  estadosDelPunto,
  siglaDelEstado,
  horaDeCiudadNueva,
  idiomaDeFabrica,
  sinAcentos,
  zonaDeFabrica,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import { cobertura } from './territorio';
import { zonaRecibeConductores } from './zonaRecibeConductores';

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
  /** El estado por el que se agrupó (vacío donde el nombre basta). */
  grupoEstado: string;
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

/**
 * C-ZONA-HORA-ESTADO: países donde el mismo nombre de ciudad se repite entre estados (Springfield,
 * Columbus…). Ahí la ciudad se reconoce por su nombre Y su estado; en los demás, por su nombre, como siempre.
 */
const CIUDAD_CON_ESTADO: ReadonlySet<string> = new Set(['US']);
/** La cobertura que se le supone a una ciudad que no la tiene guardada. */
const COBERTURA_SIN_DATO_KM = 60;
/** Cerca de una frontera entre estados: hasta aquí sigue siendo la ciudad que eligió el conductor. */
const CERCA_DE_FRONTERA_KM = 150;
/** El estado tal como se agrupa: vacío fuera de esos países y cuando no se conoce. */
const SQL_ESTADO = `CASE WHEN upper(u.lugar_pais) IN (${[...CIUDAD_CON_ESTADO].map((p) => `'${p}'`).join(', ')})
  THEN upper(trim(coalesce(u.lugar_estado, ''))) ELSE '' END`;

/**
 * La ciudad que ya existe con ese nombre (y, donde se repite, en ese estado). Una guardada SIN estado se
 * reconoce así: manda la ciudad que el conductor eligió al registrarse, que trae su estado. Si el centro de
 * la guardada cae en ese estado, es la suya, aunque el equipo haya movido el centro. Donde los recuadros de
 * dos estados se cruzan, además tiene que estar cerca. Sin estado del conductor, vale su cobertura.
 */
async function ciudadQueYaExiste(db: D1Database, g: Grupo, pais: string) {
  const { results } = await db
    .prepare(
      `SELECT id, coalesce(region, '') AS region, lat, lng, radio_km FROM zonas
        WHERE upper(pais) = ? AND lower(trim(nombre)) = ?`,
    )
    .bind(pais, String(g.ciudad).toLowerCase())
    .all<{ id: string; region: string; lat: number; lng: number; radio_km: number | null }>();
  if (!CIUDAD_CON_ESTADO.has(pais)) return results[0] ?? null;
  const estado = siglaDelEstado('', g.estado ?? '');
  const candidatas = results.map((z) => ({
    z,
    suyo: siglaDelEstado(z.id, z.region),
    km: distanciaKm({ lat: z.lat, lng: z.lng }, { lat: Number(g.lat), lng: Number(g.lng) }),
  }));
  const mismoEstado = estado ? candidatas.find((x) => x.suyo === estado) : undefined;
  if (mismoEstado) return mismoEstado.z;
  const esLaSuya = (x: (typeof candidatas)[number]) => {
    if (estado && x.suyo) return false;
    if (x.km <= (Number(x.z.radio_km) || COBERTURA_SIN_DATO_KM)) return true;
    if (!estado) return false;
    const posibles = estadosDelPunto(pais, x.z.lat, x.z.lng);
    return posibles.includes(estado) && (posibles.length === 1 || x.km <= CERCA_DE_FRONTERA_KM);
  };
  return candidatas.sort((x, y) => x.km - y.km).find(esLaSuya)?.z ?? null;
}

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
async function copiarPrecios(db: D1Database, nueva: string, fuente: string, pais: string) {
  // C-CARRO-EEUU: donde los pasajeros se regulan por estado, la ciudad nueva no hereda ni la tarifa ni
  // el encendido de un servicio que lleva personas. Lo demás (comida, envíos) se copia como siempre.
  const sinPasajeros = PAISES_PASAJEROS_POR_ESTADO.has(pais.toUpperCase())
    ? ' AND servicio_id NOT IN (SELECT id FROM servicios WHERE transporta_personas = 1)'
    : '';
  const tarifas = await db
    .prepare('SELECT * FROM tarifas_viaje WHERE zona_id = ?' + sinPasajeros)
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
    .prepare(
      "SELECT servicio_id FROM servicios_zona WHERE zona_id = ? AND estado = 'disponible'" +
        sinPasajeros,
    )
    .bind(fuente)
    .all<{ servicio_id: string }>();
  // C-ZONA-DENTRO-DE-OTRA: el disparador `zonas_catalogo_alta` ya dejó cada servicio «proximamente» al
  // crear la zona, así que un INSERT OR IGNORE no encendía nada (Moto y Carro quedaban apagados). Se pasa
  // a «disponible» lo que la ciudad fuente tiene disponible; si la base lo rechaza, sigue con el resto.
  for (const s of servicios.results ?? [])
    await db
      .prepare(
        `UPDATE servicios_zona SET estado = 'disponible', actualizado_en = datetime('now')
          WHERE servicio_id = ? AND zona_id = ? AND estado = 'proximamente'`,
      )
      .bind(s.servicio_id, nueva)
      .run()
      .catch((e: unknown) =>
        console.error('zonas automáticas: no se encendió', s.servicio_id, String(e)),
      );
}

/**
 * C-ZONA-DENTRO-DE-OTRA (11 dic 2026, Valencia y Maracay) — todos los países. La zona abierta que ya
 * atiende ese punto (sus áreas o su círculo), si es del mismo país. Ahí no se crea otra ciudad: un
 * conductor que esperaba porque su ciudad todavía no recibe conductores (C-ZONA-SIN-PANICO-SIN-CONDUCTORES)
 * abría una zona propia con su nombre de barrio (Naguanagua, San Diego…) o entraba por el nombre a la
 * zona que lo frenaba. La zona nueva no atendía a nadie (gana el polígono de la ciudad) y él quedaba
 * en una ciudad sin servicios.
 */
async function zonaQueYaAtiende(db: D1Database, pais: string, lat: number, lng: number) {
  const c = await cobertura(db, lat, lng);
  if (c.estado !== 'dentro' || !c.zona) return null;
  return String(c.zona.pais).toUpperCase() === pais ? String(c.zona.id) : null;
}

/** Pone a los repartidores de esa ciudad en la zona (sin tocar a quien ya tiene una zona valida). */
async function asignarConductores(db: D1Database, pais: string, g: Grupo, zonaId: string) {
  await db
    .prepare(
      'UPDATE usuarios AS u SET zona_id = ? ' +
        "WHERE rol = 'repartidor' AND activo = 1 " +
        'AND upper(lugar_pais) = ? AND lower(trim(lugar_ciudad)) = ? ' +
        `AND ${SQL_ESTADO} = ? ` +
        'AND NOT EXISTS (SELECT 1 FROM zonas z WHERE z.id = u.zona_id)',
    )
    .bind(zonaId, pais, String(g.ciudad).trim().toLowerCase(), g.grupoEstado)
    .run();
}

/** Crea y enciende una zona por cada ciudad con repartidores y sin zona. Idempotente. */
export async function abrirZonasDeConductores(
  db: D1Database,
  /**
   * C-BASE-POR-PAIS fase 3: la base donde vive la configuración (la central). Los conductores se leen
   * en `db` (su estado); la zona y sus precios se crean en la central y llegan al estado al momento.
   */
  config: D1Database = db,
): Promise<{ creadas: ZonaCreada[] }> {
  const { results } = await db
    .prepare(
      'SELECT upper(u.lugar_pais) AS pais, trim(u.lugar_ciudad) AS ciudad, ' +
        `${SQL_ESTADO} AS grupoEstado, ` +
        'u.lugar_estado AS estado, u.lugar_municipio AS municipio, ' +
        'avg(u.lugar_lat) AS lat, avg(u.lugar_lng) AS lng, count(*) AS conductores ' +
        'FROM usuarios u ' +
        "WHERE u.rol = 'repartidor' AND u.activo = 1 AND coalesce(u.es_prueba, 0) = 0 " +
        "AND u.lugar_ciudad IS NOT NULL AND trim(u.lugar_ciudad) <> '' " +
        "AND u.lugar_pais IS NOT NULL AND trim(u.lugar_pais) <> '' " +
        'AND u.lugar_lat IS NOT NULL AND u.lugar_lng IS NOT NULL ' +
        'AND NOT EXISTS (SELECT 1 FROM zonas z WHERE z.id = u.zona_id) ' +
        `GROUP BY lower(trim(u.lugar_ciudad)), upper(u.lugar_pais), ${SQL_ESTADO}`,
    )
    .all<Grupo>();
  const creadas: ZonaCreada[] = [];
  for (const g of results ?? []) {
    const pais = String(g.pais).toUpperCase();
    const ciudad = String(g.ciudad);
    if (!/^[A-Z]{2}$/.test(pais) || !ciudad) continue;
    // C-ZONA-DENTRO-DE-OTRA: si una zona abierta ya atiende el punto, no se crea otra. Sus conductores
    // pasan a ella solo si ella recibe conductores (C-ZONA-SIN-PANICO-SIN-CONDUCTORES); si no, siguen
    // esperando: abrir una zona al lado nunca es la vía para saltarse esa regla.
    const atiende = await zonaQueYaAtiende(config, pais, Number(g.lat), Number(g.lng));
    if (atiende) {
      if (await zonaRecibeConductores(config, atiende))
        await asignarConductores(db, pais, g, atiende);
      continue;
    }
    const ya = await ciudadQueYaExiste(config, g, pais);
    if (ya) {
      if (await zonaRecibeConductores(config, ya.id)) await asignarConductores(db, pais, g, ya.id);
      continue;
    }
    let id = idDeZona(pais, ciudad);
    const tomado = (x: string) =>
      config.prepare('SELECT id FROM zonas WHERE id = ?').bind(x).first();
    // El segundo Springfield lleva su estado en el código (US-MA-SPRINGFIELD); si no, un número al final.
    const estado = CIUDAD_CON_ESTADO.has(pais) ? siglaDelEstado('', g.estado ?? '') : null;
    if (estado && (await tomado(id))) id = id.replace('-', `-${estado}-`).slice(0, 60);
    if (await tomado(id)) id = id + '-' + String(Date.now()).slice(-4);
    const { moneda } = zonaDeFabrica(pais);
    const lat = Number(g.lat);
    const lng = Number(g.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    // C-ZONA-HORA-ESTADO: el estado sale del lugar que eligieron sus conductores al registrarse (el código
    // corto de la ciudad no lo lleva), y el punto, del promedio de sus coordenadas.
    const { zonaHoraria } = horaDeCiudadNueva({ id, pais, region: g.estado, lat, lng });
    await config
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
        // C-ZONA-IDIOMA: el de su país (antes español para todos, también en Estados Unidos).
        idiomaDeFabrica(pais),
      )
      .run();
    const fuente = await zonaConPreciosCerca(config, pais, id, lat, lng);
    if (fuente) await copiarPrecios(config, id, fuente, pais);
    // El estado recibe la zona nueva antes de que sus conductores la nombren.
    if (config !== db) await (await import('./replicaGlobal')).replicarGlobales(config, db);
    await asignarConductores(db, pais, g, id);
    creadas.push({ id, nombre: ciudad, conductores: Number(g.conductores ?? 0) });
  }
  // C-PANICO-SIN-COPIA: la ciudad que se abre sola NO recibe el teléfono de pánico de otra (nadie pone el
  // número de una persona sin su permiso); su pánico llega al equipo central (C-PANICO-CENTRAL).
  return { creadas };
}
