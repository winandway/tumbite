import {
  type MontosTarifa,
  SERVICIO_MOTOCARGA,
  SERVICIO_MOTOCARRO,
  motocargaEntreMotoYCarro,
  muestraMotocarga,
  muestraMotocarro,
  precioRutaMotocarga,
  tarifaMotocargaPuntoMedio,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import { clavePasajerosPais, esquemaAperturaPais } from './pasajerosPais';
import { leerMarcaSemilla, semillaPorCorrer } from './semillaTabuladorVigia';

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia: «tienen su propio precio… intermedio entre
 * las motos de 2 ruedas y los autos… lo mismo va a estar en toda Venezuela») — Venezuela (los países
 * cuyo perfil ofrece Motocarga). La semilla de UNA sola vez que abre Motocarga y le pone precio:
 *
 * 1. La agrega a la apertura del país (la MISMA compuerta de Moto, Carro, Envíos y Carga), solo si el
 *    país ya tiene Moto abierto, y la declara atendida por el código (como lo hace el panel al abrir).
 * 2. En cada ciudad ACTIVA del país con Moto abierto y con tarifa de Moto y de Carro en la misma moneda:
 *    tarifa propia de Motocarga con mínimo, base, por kilómetro y por minuto en el punto medio entre
 *    Moto y Carro (`tarifaMotocargaPuntoMedio`, redondeo de la ciudad); lo demás (espera,
 *    cancelación, noche, tope dinámico…) igual que Moto. Solo si la ciudad no tiene ya una de Motocarga.
 * 3. Abre Motocarga en esa ciudad, salvo que el equipo ya haya decidido otra cosa ahí.
 * 4. Precios fijos por lugar (C-PRECIO-ZONA): cada trayecto que tiene precio de Moto Y de Carro
 *    (mismo origen y mismo destino) nace para Motocarga en el punto medio, nunca bajo el mínimo de su
 *    tarifa (C-CARRERA-MINIMA).
 *
 * Una ciudad donde el punto medio no quedaría estrictamente entre Moto y Carro (Moto igual o más cara
 * que Carro) NO se siembra: queda anotada en la marca para que el equipo la mire.
 *
 * Marca, reintento y canario como las demás semillas (`leerMarcaSemilla`, C-TABULADOR-VIGIA): la marca
 * se toma antes de escribir; si el lote falla queda en «error» y la próxima publicación lo reintenta.
 * Después de la marca, la tarifa y los precios son del panel: otra publicación no los toca.
 */
export const CLAVE_SEMILLA_MOTOCARGA = 'semilla:motocarga:v1';
/**
 * C-MOTOCARRO (13 dic 2026, Richard por Gerencia): la MISMA semilla, con su propia marca, para el
 * Motocarro (la de tres ruedas cerrada, con techo, que lleva pasajeros): su tarifa es la misma
 * intermedia de la Motocarga (punto medio entre Moto y Carro de cada ciudad), con sus precios fijos y
 * el piso de la ciudad. El precio final lo ajusta Richard en el panel.
 */
export const CLAVE_SEMILLA_MOTOCARRO = 'semilla:motocarro:v1';

/** Qué servicio de tres ruedas siembra cada pasada. */
export type ConfigSemillaTresRuedas = {
  clave: string;
  servicio: string;
  candado: string;
  nombre: string;
  paises: string[];
};
/** Presupuesto de la nube: un solo lote, como mucho esto (si pasa, no escribe nada). */
export const TOPE_ESCRITURAS_SEMILLA_MOTOCARGA = 1500;
/** Los países que se miran (los que ofrecen Motocarga en su perfil). */
export const PAISES_SEMILLA_MOTOCARGA = ['VE', 'PE', 'US', 'CO'].filter(muestraMotocarga);
export const PAISES_SEMILLA_MOTOCARRO = ['VE', 'PE', 'US', 'CO'].filter(muestraMotocarro);

export const SEMILLA_MOTOCARGA: ConfigSemillaTresRuedas = {
  clave: CLAVE_SEMILLA_MOTOCARGA,
  servicio: SERVICIO_MOTOCARGA,
  candado: 'C-MOTOCARGA',
  nombre: 'Motocarga',
  paises: PAISES_SEMILLA_MOTOCARGA,
};
export const SEMILLA_MOTOCARRO: ConfigSemillaTresRuedas = {
  clave: CLAVE_SEMILLA_MOTOCARRO,
  servicio: SERVICIO_MOTOCARRO,
  candado: 'C-MOTOCARRO',
  nombre: 'Motocarro',
  paises: PAISES_SEMILLA_MOTOCARRO,
};

type FilaTarifaMin = {
  id: string;
  servicio_id: string;
  zona_id: string;
  moneda: string;
  base: number;
  por_km: number;
  por_minuto: number;
  minimo: number;
  redondeo: number;
};

type FilaRuta = {
  servicio_id: string;
  zona_id: string;
  moneda: string;
  desde_lat: number | null;
  desde_lng: number | null;
  desde_radio_km: number | null;
  desde_nombre: string | null;
  hasta_lat: number;
  hasta_lng: number;
  hasta_radio_km: number;
  hasta_nombre: string;
  precio: number;
  precio_ida_vuelta: number | null;
  grupo: string | null;
  revisar: number;
};

const montos = (f: FilaTarifaMin): MontosTarifa => ({
  base: f.base,
  porKm: f.por_km,
  porMinuto: f.por_minuto,
  minimo: f.minimo,
});

const llano = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** El mismo trayecto (para emparejar el precio de Moto con el de Carro): origen y destino por nombre. */
export const llaveTrayecto = (r: Pick<FilaRuta, 'desde_nombre' | 'hasta_nombre'>) =>
  `${llano(r.desde_nombre)}\u0000${llano(r.hasta_nombre)}`;

export type CiudadSembrada = {
  zona: string;
  moneda: string;
  moto: MontosTarifa;
  motocarga: MontosTarifa;
  carro: MontosTarifa;
  rutas: number;
};
export type ResultadoSemillaMotocarga = {
  ciudades: CiudadSembrada[];
  omitidas: { zona: string; motivo: string }[];
  aperturas: string[];
  escrituras: number;
};

/**
 * El plan puro de una ciudad: la tarifa de Motocarga y sus rutas (o el motivo para no sembrarla).
 * Sin base de datos: lo prueba `semillaMotocarga.test.ts`.
 */
export function planCiudadMotocarga(
  moto: FilaTarifaMin | undefined,
  carro: FilaTarifaMin | undefined,
  rutasMoto: readonly FilaRuta[],
  rutasCarro: readonly FilaRuta[],
  rutasMotocarga: readonly FilaRuta[],
  servicio: string = SERVICIO_MOTOCARGA,
):
  | { ok: true; tarifa: MontosTarifa; rutas: (FilaRuta & { precio: number })[] }
  | { ok: false; motivo: string } {
  if (!moto) return { ok: false, motivo: 'sin tarifa de Moto' };
  if (!carro) return { ok: false, motivo: 'sin tarifa de Carro' };
  if (moto.moneda !== carro.moneda)
    return { ok: false, motivo: 'Moto y Carro en monedas distintas' };
  const tarifa = tarifaMotocargaPuntoMedio(montos(moto), montos(carro), moto.redondeo);
  if (!motocargaEntreMotoYCarro(montos(moto), tarifa, montos(carro)))
    return {
      ok: false,
      motivo: 'Moto no es más barata que Carro: el punto medio no queda entre los dos',
    };
  const deCarro = new Map(
    rutasCarro.filter((r) => r.moneda === moto.moneda).map((r) => [llaveTrayecto(r), r]),
  );
  const ya = new Set(rutasMotocarga.map(llaveTrayecto));
  const rutas: (FilaRuta & { precio: number })[] = [];
  for (const m of rutasMoto) {
    if (m.moneda !== moto.moneda) continue;
    const llave = llaveTrayecto(m);
    const c = deCarro.get(llave);
    if (!c || ya.has(llave)) continue;
    ya.add(llave);
    rutas.push({
      ...m,
      servicio_id: servicio,
      precio: precioRutaMotocarga(m.precio, c.precio, tarifa.minimo, moto.redondeo),
      precio_ida_vuelta:
        m.precio_ida_vuelta != null && c.precio_ida_vuelta != null
          ? precioRutaMotocarga(
              m.precio_ida_vuelta,
              c.precio_ida_vuelta,
              tarifa.minimo,
              moto.redondeo,
            )
          : null,
    });
  }
  return { ok: true, tarifa, rutas };
}

/** Canario: ok (sembrado), pendiente (sin marca o corriendo) o error (falló o quedó colgada). */
export async function saludSemillaMotocarga(
  db: D1Database,
  clave: string = CLAVE_SEMILLA_MOTOCARGA,
): Promise<'ok' | 'pendiente' | 'error'> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(clave)
    .first<{ valor: string }>();
  const m = leerMarcaSemilla(f?.valor);
  if (!m) return 'pendiente';
  if (m.estado === 'sembrado') return 'ok';
  if (m.estado === 'error') return 'error';
  return semillaPorCorrer(m) ? 'error' : 'pendiente';
}

/** Devuelve lo que sembró, o null si no corrió (ya corrió o corre en otro servidor). */
export const sembrarMotocarga = (db: D1Database) => sembrarTresRuedas(db, SEMILLA_MOTOCARGA);
/** C-MOTOCARRO: la misma semilla para el Motocarro, con su propia marca. */
export const sembrarMotocarro = (db: D1Database) => sembrarTresRuedas(db, SEMILLA_MOTOCARRO);

export async function sembrarTresRuedas(
  db: D1Database,
  cfg: ConfigSemillaTresRuedas,
): Promise<ResultadoSemillaMotocarga | null> {
  const CLAVE_SEMILLA_MOTOCARGA = cfg.clave;
  const SERVICIO_MOTOCARGA = cfg.servicio;
  const PAISES_SEMILLA_MOTOCARGA = cfg.paises;
  if (!PAISES_SEMILLA_MOTOCARGA.length) return null;
  const corriendo = JSON.stringify({ estado: 'corriendo', desde: new Date().toISOString() });
  const marca = await db
    .prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
    .bind(CLAVE_SEMILLA_MOTOCARGA, corriendo)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) {
    const vieja = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_SEMILLA_MOTOCARGA)
      .first<{ valor: string }>();
    if (!vieja || !semillaPorCorrer(leerMarcaSemilla(vieja.valor))) return null;
    const tomada = await db
      .prepare(
        "UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ? AND valor = ?",
      )
      .bind(corriendo, CLAVE_SEMILLA_MOTOCARGA, vieja.valor)
      .run();
    if (!Number(tomada.meta?.changes ?? 0)) return null;
  }
  try {
    const paises = PAISES_SEMILLA_MOTOCARGA;
    const marcas = paises.map(() => '?').join(',');
    const [aperturas, zonas, tarifas, rutas, implementado] = await db.batch<
      Record<string, unknown>
    >([
      db
        .prepare(`SELECT clave, valor FROM config WHERE clave IN (${marcas})`)
        .bind(...paises.map(clavePasajerosPais)),
      // Las ciudades activas de esos países con Moto abierto (y si Motocarga ya la tocó el equipo).
      db
        .prepare(
          `SELECT z.id, z.pais,
                  (SELECT m.estado FROM servicios_zona m WHERE m.servicio_id = ? AND m.zona_id = z.id) AS estado_mc,
                  (SELECT m.actualizado_por FROM servicios_zona m WHERE m.servicio_id = ? AND m.zona_id = z.id) AS por_mc
             FROM zonas z
             JOIN servicios_zona sz ON sz.zona_id = z.id AND sz.servicio_id = 'moto' AND sz.estado = 'disponible'
            WHERE z.activa = 1 AND z.pais IN (${marcas})`,
        )
        .bind(SERVICIO_MOTOCARGA, SERVICIO_MOTOCARGA, ...paises),
      db
        .prepare(
          `SELECT t.id, t.servicio_id, t.zona_id, t.moneda, t.base, t.por_km, t.por_minuto, t.minimo, t.redondeo
           FROM tarifas_viaje t JOIN zonas z ON z.id = t.zona_id
          WHERE t.activa = 1 AND t.servicio_id IN ('moto', 'carro', '${SERVICIO_MOTOCARGA}')
            AND z.pais IN (${marcas})`,
        )
        .bind(...paises),
      db
        .prepare(
          `SELECT r.servicio_id, r.zona_id, r.moneda, r.desde_lat, r.desde_lng, r.desde_radio_km, r.desde_nombre,
                r.hasta_lat, r.hasta_lng, r.hasta_radio_km, r.hasta_nombre, r.precio, r.precio_ida_vuelta,
                r.grupo, r.revisar
           FROM rutas_precio_zona r JOIN zonas z ON z.id = r.zona_id
          WHERE r.activa = 1 AND r.servicio_id IN ('moto', 'carro', '${SERVICIO_MOTOCARGA}')
            AND z.pais IN (${marcas})
          LIMIT 5000`,
        )
        .bind(...paises),
      db
        .prepare('SELECT 1 AS si FROM servicios_implementados WHERE servicio_id = ?')
        .bind(SERVICIO_MOTOCARGA),
    ]);
    const sentencias: D1PreparedStatement[] = [];
    const resultado: ResultadoSemillaMotocarga = {
      ciudades: [],
      omitidas: [],
      aperturas: [],
      escrituras: 0,
    };

    // 1. La apertura del país: Motocarga se suma donde Moto ya está abierto.
    const conApertura = new Set<string>();
    for (const f of (aperturas?.results ?? []) as { clave: string; valor: string }[]) {
      const pais = f.clave.slice('pasajeros_pais:'.length);
      let a;
      try {
        a = esquemaAperturaPais.parse(JSON.parse(f.valor));
      } catch {
        resultado.omitidas.push({ zona: pais, motivo: 'apertura del país ilegible' });
        continue;
      }
      if (!a.servicios.includes('moto')) continue;
      conApertura.add(pais);
      if (a.servicios.includes(SERVICIO_MOTOCARGA)) continue;
      const nueva = { ...a, servicios: [...a.servicios, SERVICIO_MOTOCARGA] };
      sentencias.push(
        db
          .prepare(
            "UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ? AND valor = ?",
          )
          .bind(JSON.stringify(nueva), f.clave, f.valor),
      );
      resultado.aperturas.push(pais);
    }
    // En el sitio de pruebas Motocarga ya está declarada (SERVICIOS_EN_PRUEBA): ahí no hace falta apertura.
    const declarada = Boolean((implementado?.results ?? []).length);
    const puedeAbrir = (pais: string) => declarada || conApertura.has(pais);
    if (conApertura.size && !declarada)
      sentencias.push(
        db
          .prepare(
            'INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES (?, 1)',
          )
          .bind(SERVICIO_MOTOCARGA),
      );
    if (declarada || conApertura.size)
      sentencias.push(
        db
          .prepare(
            "UPDATE servicios SET estado = 'disponible', actualizado_en = datetime('now') WHERE id = ? AND estado <> 'disponible'",
          )
          .bind(SERVICIO_MOTOCARGA),
      );

    // 2 a 4. Cada ciudad.
    const filasTarifa = (tarifas?.results ?? []) as FilaTarifaMin[];
    const filasRuta = (rutas?.results ?? []) as FilaRuta[];
    for (const z of (zonas?.results ?? []) as {
      id: string;
      pais: string;
      estado_mc: string | null;
      por_mc: string | null;
    }[]) {
      const deZona = (s: string) =>
        filasTarifa.find((t) => t.zona_id === z.id && t.servicio_id === s);
      const rutasDe = (s: string) =>
        filasRuta.filter((r) => r.zona_id === z.id && r.servicio_id === s);
      const moto = deZona('moto');
      const carro = deZona('carro');
      const existente = deZona(SERVICIO_MOTOCARGA);
      const plan = planCiudadMotocarga(
        moto,
        carro,
        rutasDe('moto'),
        rutasDe('carro'),
        rutasDe(SERVICIO_MOTOCARGA),
        SERVICIO_MOTOCARGA,
      );
      if (!plan.ok || !moto || !carro) {
        resultado.omitidas.push({ zona: z.id, motivo: plan.ok ? 'sin tarifa' : plan.motivo });
        continue;
      }
      if (!existente)
        sentencias.push(
          db
            .prepare(
              `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
                 espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
                 tope_dinamico_pb, redondeo, cargo_fijo, factor_calle_pb, velocidad_kmh, espera_parada_gratis_s,
                 km_maximo, umbral_precio_zona_pb, recargo_noche_pb, noche_desde_h, noche_hasta_h, de_prueba, motivo)
               SELECT ?, ?, zona_id, moneda, ?, ?, ?, ?,
                 espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
                 tope_dinamico_pb, redondeo, cargo_fijo, factor_calle_pb, velocidad_kmh, espera_parada_gratis_s,
                 km_maximo, umbral_precio_zona_pb, recargo_noche_pb, noche_desde_h, noche_hasta_h, de_prueba, ?
                 FROM tarifas_viaje WHERE id = ? AND activa = 1
                  AND NOT EXISTS (SELECT 1 FROM tarifas_viaje x
                                   WHERE x.servicio_id = ? AND x.zona_id = ? AND x.activa = 1)`,
            )
            .bind(
              nuevoId(),
              SERVICIO_MOTOCARGA,
              plan.tarifa.base,
              plan.tarifa.porKm,
              plan.tarifa.porMinuto,
              plan.tarifa.minimo,
              `${cfg.candado}: punto medio entre Moto y Carro de la ciudad (13 dic 2026)`,
              moto.id,
              SERVICIO_MOTOCARGA,
              z.id,
            ),
        );
      const minimo = existente?.minimo ?? plan.tarifa.minimo;
      for (const r of plan.rutas)
        sentencias.push(
          db
            .prepare(
              `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
                 desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, precio_ida_vuelta,
                 creada_por, actualizada_por, grupo, revisar)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              nuevoId(),
              z.id,
              SERVICIO_MOTOCARGA,
              r.moneda,
              r.desde_lat,
              r.desde_lng,
              r.desde_radio_km,
              r.desde_nombre,
              r.hasta_lat,
              r.hasta_lng,
              r.hasta_radio_km,
              r.hasta_nombre,
              Math.max(r.precio, minimo),
              r.precio_ida_vuelta == null ? null : Math.max(r.precio_ida_vuelta, minimo),
              cfg.candado,
              cfg.candado,
              r.grupo,
              r.revisar,
            ),
        );
      // Se abre en la ciudad solo si el país la permite y el equipo no decidió otra cosa ahí.
      if (puedeAbrir(z.pais) && z.estado_mc !== 'disponible' && !z.por_mc)
        sentencias.push(
          db
            .prepare(
              `UPDATE servicios_zona SET estado = 'disponible', motivo = ?,
                 actualizado_en = datetime('now')
               WHERE servicio_id = ? AND zona_id = ? AND estado = 'proximamente' AND actualizado_por IS NULL`,
            )
            .bind(cfg.candado, SERVICIO_MOTOCARGA, z.id),
        );
      resultado.ciudades.push({
        zona: z.id,
        moneda: moto.moneda,
        moto: montos(moto),
        motocarga: existente ? montos(existente) : plan.tarifa,
        carro: montos(carro),
        rutas: plan.rutas.length,
      });
    }
    // Nada que sembrar todavía (base nueva, Venezuela sin ciudades con Moto): la marca se suelta y la
    // próxima publicación lo vuelve a mirar, como la semilla de El Vigía sin su zona.
    if (!resultado.ciudades.length && !resultado.aperturas.length) {
      await db
        .prepare('DELETE FROM config WHERE clave = ? AND valor = ?')
        .bind(CLAVE_SEMILLA_MOTOCARGA, corriendo)
        .run();
      return null;
    }
    // + la marca (al empezar) y su cierre (al final del lote).
    resultado.escrituras = sentencias.length + 2;
    if (resultado.escrituras > TOPE_ESCRITURAS_SEMILLA_MOTOCARGA)
      throw new Error(`semilla ${cfg.nombre}: ${resultado.escrituras} escrituras pasan el tope`);
    sentencias.push(
      db
        .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
        .bind(JSON.stringify({ hecha: true, ...resultado }), CLAVE_SEMILLA_MOTOCARGA),
    );
    await db.batch(sentencias);
    console.warn(
      `semilla: ${cfg.nombre} en ${resultado.ciudades.length} ciudades (${resultado.omitidas.length} sin sembrar) (${cfg.candado})`,
    );
    return resultado;
  } catch (e) {
    await db
      .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
      .bind(
        JSON.stringify({
          estado: 'error',
          error: String(e).slice(0, 300),
          cuando: new Date().toISOString(),
        }),
        CLAVE_SEMILLA_MOTOCARGA,
      )
      .run()
      .catch((x: unknown) => console.error(`semilla ${cfg.nombre}: no se pudo anotar el error`, x));
    throw e;
  }
}

/**
 * C-MOTOCARRO (13 dic 2026, Richard: «si alguien selecciona motorratón, tienes que cambiar ese usuario a
 * una moto normal»): el «motorratón» se retiró. Una sola vez, toda moto marcada como motorratón pasa a
 * moto normal («auto», como cualquier moto). Gerencia contó cero en producción; la migración queda por si acaso. Lo que
 * manden después las apps instaladas ya lo guarda el servidor como moto normal (`carroceriaDeMoto`).
 */
export const CLAVE_RETIRO_MOTORRATON = 'migracion:motorraton-a-moto:v1';
export async function retirarMotorraton(db: D1Database): Promise<number | null> {
  const marca = await db
    .prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
    .bind(CLAVE_RETIRO_MOTORRATON, JSON.stringify({ estado: 'corriendo' }))
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  const r = await db
    .prepare(
      "UPDATE vehiculos SET carroceria = 'auto' WHERE tipo = 'moto' AND carroceria = 'motorraton'",
    )
    .run();
  const cambiados = Number(r.meta?.changes ?? 0);
  await db
    .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
    .bind(JSON.stringify({ hecha: true, vehiculos: cambiados }), CLAVE_RETIRO_MOTORRATON)
    .run();
  return cambiados;
}
