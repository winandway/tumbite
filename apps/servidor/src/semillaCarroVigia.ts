import { nuevoId } from './cripto';
import { leerMarcaSemilla, semillaPorCorrer } from './semillaTabuladorVigia';

/**
 * C-PRECIOS-CARRO-VIGIA (14 dic 2026, Richard por Gerencia: «Esa lista de precios que me pasaste queda
 * aprobada para que la cargue de emergencia en El Vigía… arranque con eso, urgente») — Venezuela, El
 * Vigía, solo Carro. La moto, la Motocarga y el Motocarro no se tocan.
 *
 * UNA sola vez por base:
 * 1. Cada lugar de la lista nueva nace como precio fijo de CARRO (`rutas_precio_zona`) sobre el MISMO
 *    punto, radio, salida y grupo de su ruta de moto (los pueblos lejanos pasan el radio de la ciudad y el
 *    panel no los deja cargar a mano). El precio es lo que RECIBE el conductor de día: la comisión (la
 *    paga el cliente) y el recargo de noche los suma la app.
 * 2. Enciende el tabulador exacto SOLO para el carro de El Vigía (C-TABULADOR-EXACTO-SERVICIO): el
 *    conductor recibe lo que escribió en la hoja aunque la tarifa por km calcule menos.
 * - Centro y Av. 15 no llevan ruta: van por la regla del kilómetro (mínimo 2,17; el cliente paga 2,50).
 * - Un lugar que ya tiene precio de carro (el equipo lo puso en el panel) no se pisa; un exacto ya
 *   decidido por el equipo tampoco.
 * - Sin la ciudad o sin su tarifa de carro en dólares no escribe nada ni pone la marca: lo vuelve a
 *   intentar en la publicación siguiente.
 * - Presupuesto (regla de la nube): como mucho 81 rutas, el exacto y la marca (la marca dice cuántas).
 * Fuente de los precios: docs/PRECIOS-CARRO-EL-VIGIA-2026-12-14.md (hojas de los conductores y tarifa).
 */
export const CLAVE_SEMILLA_CARRO_VIGIA = 'semilla:precios-carro-vigia:v1';
export const ZONA_CARRO_VIGIA = 'VE-MER-ELVIGIA';

/** Lo que recibe el conductor de día, en centavos de dólar, por lugar (el nombre de la ruta de moto). */
export const PRECIOS_CARRO_VIGIA: ReadonlyMap<string, number> = new Map([
  ['23 de Enero', 250],
  ['Buenos Aires (Asodega)', 270],
  ['Campo Alegre', 270],
  ['Cementerio Onia', 410],
  ['Colinas de Buenos Aires', 350],
  ['El Bosque', 250],
  ['La Motoza', 320],
  ['La Pedregosa (Redoma)', 250],
  ['La Pedregosa ULA', 410],
  ['La Playita', 260],
  ['La Páez', 260],
  ['Las Primicias', 300],
  ['Paraíso', 280],
  ['Alcabala Vera Agua', 730],
  ['Caracolí', 1600],
  ['Casigua El Cubo', 7250],
  ['Cañito', 750],
  ['Caño Frío', 460],
  ['El Guayabo', 5750],
  ['El Taparo', 250],
  ['El Ubito', 1600],
  ['Encontrado', 6100],
  ['KM 35', 1700],
  ['Los Pozones', 400],
  ['Moralito', 2100],
  ['Parque Chama', 300],
  ['Parque Chama II', 350],
  ['Pedeca', 350],
  ['Santa Bárbara', 3300],
  ['Santa Cruz Zulia', 3950],
  ['Alcabala La Victoria', 1750],
  ['Apartadero', 6750],
  ['Bailadores', 3450],
  ['Ejido', 3500],
  ['El Anís', 1900],
  ['La Lagunillas', 2450],
  ['La Providencia', 1350],
  ['La Vega I', 270],
  ['La Vega II', 280],
  ['Mesa Bolívar', 1350],
  ['Mesa de las Palmas', 1850],
  ['Mérida', 4100],
  ['Palmita', 830],
  ['Peaje Vía Mérida', 300],
  ['Santa Cruz', 1950],
  ['Tabay', 4850],
  ['Tovar', 2600],
  ['4 Esquinas', 1900],
  ['Alta Vista', 300],
  ['Aroa I', 300],
  ['Aroa II', 270],
  ['Blanca Universidad', 270],
  ['Caja Seca', 6500],
  ['El Chivo', 2900],
  ['Guayabones', 1600],
  ['Las Delicias', 380],
  ['Los Naranjos', 1400],
  ['Los Robles', 420],
  ['Mucujepe', 800],
  ['Prado Hermoso', 260],
  ['Redoma de la Blanca', 300],
  ['Santa Elena', 2350],
  ['Tucaní', 4300],
  ['Villa los Ángeles', 270],
  ['Aguas Clara', 6850],
  ['Carlos Andrés', 500],
  ['Caño Tigre', 1550],
  ['Coloncito', 4450],
  ['Culebria', 1300],
  ['El Puerto', 6300],
  ['KM 12', 900],
  ['KM 15', 1100],
  ['KM 9', 700],
  ['La Fría', 6050],
  ['La Tendida', 1850],
  ['Los Giros', 1700],
  ['Peaje Zea', 1350],
  ['Puente de Onia', 510],
  ['San Cristóbal', 8600],
  ['San Juan de Colón', 7050],
  ['Zea', 2400],
]);

type RutaMoto = {
  hasta_nombre: string;
  hasta_lat: number;
  hasta_lng: number;
  hasta_radio_km: number;
  desde_lat: number;
  desde_lng: number;
  desde_radio_km: number;
  desde_nombre: string | null;
  grupo: string | null;
};

export type ResultadoSemillaCarroVigia =
  | { hecho: false; motivo: 'ya_sembrado' | 'sin_tarifa' }
  | { hecho: true; rutas: number; yaTenian: number; sinPunto: string[] };

const leerMarca = async (db: D1Database) =>
  leerMarcaSemilla(
    (
      await db
        .prepare('SELECT valor FROM config WHERE clave = ?')
        .bind(CLAVE_SEMILLA_CARRO_VIGIA)
        .first<{ valor: string }>()
    )?.valor,
  );

const marcar = (db: D1Database, valor: object) =>
  db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_SEMILLA_CARRO_VIGIA, JSON.stringify(valor));

export async function sembrarCarroVigia(db: D1Database): Promise<ResultadoSemillaCarroVigia> {
  if (!semillaPorCorrer(await leerMarca(db))) return { hecho: false, motivo: 'ya_sembrado' };
  const tarifa = await db
    .prepare(
      "SELECT id FROM tarifas_viaje WHERE servicio_id = 'carro' AND zona_id = ? AND activa = 1 AND moneda = 'USD' LIMIT 1",
    )
    .bind(ZONA_CARRO_VIGIA)
    .first<{ id: string }>();
  if (!tarifa) return { hecho: false, motivo: 'sin_tarifa' };
  const [motos, carros] = await db.batch([
    db
      .prepare(
        `SELECT hasta_nombre, hasta_lat, hasta_lng, hasta_radio_km, desde_lat, desde_lng, desde_radio_km,
                desde_nombre, grupo
           FROM rutas_precio_zona WHERE zona_id = ? AND servicio_id = 'moto' AND activa = 1 AND moneda = 'USD'
            AND desde_lat IS NOT NULL AND revisar = 0 ORDER BY creada_en LIMIT 400`,
      )
      .bind(ZONA_CARRO_VIGIA),
    db
      .prepare(
        "SELECT lower(hasta_nombre) AS n FROM rutas_precio_zona WHERE zona_id = ? AND servicio_id = 'carro' AND activa = 1",
      )
      .bind(ZONA_CARRO_VIGIA),
  ]);
  // La ruta de ida de cada lugar (desde la salida de la ciudad); la primera que se creó.
  const porNombre = new Map<string, RutaMoto>();
  for (const r of (motos?.results ?? []) as RutaMoto[])
    if (PRECIOS_CARRO_VIGIA.has(r.hasta_nombre) && !porNombre.has(r.hasta_nombre))
      porNombre.set(r.hasta_nombre, r);
  const yaCarro = new Set(((carros?.results ?? []) as { n: string }[]).map((x) => x.n));
  const sentencias: D1PreparedStatement[] = [];
  const sinPunto: string[] = [];
  let rutas = 0;
  let yaTenian = 0;
  for (const [lugar, precio] of PRECIOS_CARRO_VIGIA) {
    const m = porNombre.get(lugar);
    if (!m) {
      sinPunto.push(lugar);
      continue;
    }
    if (yaCarro.has(lugar.toLowerCase())) {
      yaTenian++;
      continue;
    }
    const id = nuevoId();
    rutas++;
    sentencias.push(
      db
        .prepare(
          `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
             desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por,
             grupo, revisar)
           VALUES (?, ?, 'carro', 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 0)`,
        )
        .bind(
          id,
          ZONA_CARRO_VIGIA,
          m.desde_lat,
          m.desde_lng,
          m.desde_radio_km,
          m.desde_nombre,
          m.hasta_lat,
          m.hasta_lng,
          m.hasta_radio_km,
          lugar,
          precio,
          m.grupo,
        ),
    );
  }
  sentencias.push(
    // El exacto solo para el carro de El Vigía; si el equipo ya decidió otra cosa, manda lo suyo.
    db
      .prepare(
        `INSERT INTO tabulador_exacto_servicio (zona_id, servicio_id, exacto, actualizado_por)
         VALUES (?, 'carro', 1, 'semilla') ON CONFLICT(zona_id, servicio_id) DO NOTHING`,
      )
      .bind(ZONA_CARRO_VIGIA),
    marcar(db, { hecha: true, rutas, yaTenian, sinPunto, tarifaId: tarifa.id }),
  );
  // Lotes de 100: son unas 83 sentencias; la marca va en el último.
  for (let i = 0; i < sentencias.length; i += 100) await db.batch(sentencias.slice(i, i + 100));
  return { hecho: true, rutas, yaTenian, sinPunto };
}
