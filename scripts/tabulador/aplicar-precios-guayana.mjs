// C-TABULADOR-GUAYANA-POR-DEBAJO (2 dic 2026, Richard por Gerencia: «Sí, decidido, decidido. Actualiza
// esos precios y ya avísame… quedamos por abajo de toda la competencia y con la sugerencia que tú
// haces») — Venezuela, zona VE-BOL-GUAYANA (Puerto Ordaz y San Félix).
//
// 1) El mínimo del carro baja de 3,50 a 2,50 USD (la tarifa se cierra y se abre otra igual, como el panel).
// 2) Las propuestas del tabulador con su punto se aplican con el precio del equipo de Puerto Ordaz:
//    Zona 1 (hasta 4 km) moto 1,30 y carro 2,50 (debajo de Yummy: 1,59 y 2,90 en Villa Asia → Orinokia
//    Mall) y las demás zonas en la misma proporción (moto × 0,65, carro × 0,625 sobre la propuesta de
//    Divoox), redondeado a 5 centavos. Cada sector va de ida (desde Alta Vista) y de vuelta (hasta Alta
//    Vista): el precio fijo vale en un solo sentido.
// 3) La moto queda siempre más barata que el carro; la comisión del conductor es un porcentaje (10 %),
//    así que nunca pierde dinero.
// 4) Auditoría con la frase de Richard. Las propuestas sin punto quedan «por revisar».
//
// Uso: node scripts/tabulador/aplicar-precios-guayana.mjs           → solo muestra, no escribe
//      AUTORIZACION_RICHARD="…sus palabras…" node scripts/…/aplicar-precios-guayana.mjs → aplica
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const ZONA = 'VE-BOL-GUAYANA';
const ACTOR = 'robot-tabulador';
const MINIMO_CARRO = 250;
const FACTOR = { moto: 0.65, carro: 0.625 };
const AUTORIZACION = (process.env.AUTORIZACION_RICHARD ?? '').trim();
const APLICAR = AUTORIZACION.length >= 10;

const LLAVE = execSync(
  'security find-generic-password -a tumbite -s yadominios-llave-ia-tumbite -w',
)
  .toString()
  .trim();
// El servicio de la base frena a 120 llamadas por minuto: una cada 600 ms.
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function sql(consulta, params = []) {
  await espera(600);
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLAVE}` },
    body: JSON.stringify({ sql: consulta, params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(`base: ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
  return d.resultado.results ?? [];
}
const escribir = async (consulta, params) => {
  if (!APLICAR) return;
  await sql(consulta, params);
};

const km = (a, b) => {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
};
/** Lo mismo que cotizarViaje + estimarRuta del servidor (para la auditoría y la tabla). */
function tarifaDe(t, a, b) {
  const kmCalle = (km(a, b) * t.factor_calle_pb) / 10_000;
  const seg = Math.max(60, Math.round((kmCalle / t.velocidad_kmh) * 3600));
  const sub =
    t.base + Math.round(t.por_km * kmCalle) + Math.round((t.por_minuto * seg) / 60) + t.cargo_fijo;
  return Math.max(t.minimo, sub);
}
const redondeo5 = (n) => Math.max(5, Math.round(n / 5) * 5);

const [zona] = await sql('SELECT id, nombre, moneda, lat, lng FROM zonas WHERE id = ?', [ZONA]);
const [salida] = await sql(
  'SELECT nombre, lat, lng, radio_km FROM tabulador_salidas WHERE zona_id = ?',
  [ZONA],
);
const tarifas = new Map(
  (await sql('SELECT * FROM tarifas_viaje WHERE zona_id = ? AND activa = 1', [ZONA])).map((t) => [
    t.servicio_id,
    t,
  ]),
);
const props = await sql(
  `SELECT * FROM tabulador_propuestas WHERE zona_id = ? AND estado IN ('pendiente', 'revisar')
    ORDER BY grupo, lugar, servicio_id`,
  [ZONA],
);
const rutasActivas = await sql(
  'SELECT COUNT(*) AS n FROM rutas_precio_zona WHERE zona_id = ? AND activa = 1',
  [ZONA],
);
console.log(
  `${zona.nombre}: ${props.length} propuestas por decidir, ${rutasActivas[0].n} rutas fijas activas.`,
);

// 1) Mínimo del carro.
const carro = tarifas.get('carro');
const carroNueva = { ...carro, minimo: MINIMO_CARRO };
if (carro.minimo !== MINIMO_CARRO) {
  console.log(`Carro: mínimo ${carro.minimo / 100} → ${MINIMO_CARRO / 100} USD`);
  const id = randomUUID();
  const columnas = Object.keys(carro).filter(
    (k) =>
      !['id', 'creada_en', 'cerrada_en', 'activa', 'creada_por', 'motivo', 'minimo'].includes(k),
  );
  await escribir(
    "UPDATE tarifas_viaje SET activa = 0, cerrada_en = datetime('now') WHERE id = ? AND activa = 1",
    [carro.id],
  );
  await escribir(
    `INSERT INTO tarifas_viaje (id, ${columnas.join(', ')}, minimo, activa, creada_por, motivo)
     VALUES (?, ${columnas.map(() => '?').join(', ')}, ?, 1, ?, ?)`,
    [
      id,
      ...columnas.map((k) => new Map(Object.entries(carro)).get(k)),
      MINIMO_CARRO,
      ACTOR,
      `Mínimo del carro a 2,50 (Richard, 2 dic 2026, por Gerencia): ${AUTORIZACION}`,
    ],
  );
  await escribir(
    'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    [
      ACTOR,
      'viaje.tarifa',
      `tarifa:carro:${ZONA}`,
      JSON.stringify(carro),
      JSON.stringify({ id, minimo: MINIMO_CARRO, autorizacion: AUTORIZACION }),
    ],
  );
} else console.log('Carro: el mínimo ya es 2,50.');

// 2) Las propuestas con punto.
const tabla = [];
const porLugar = new Map();
for (const p of props) {
  if (p.lat == null || p.lng == null) {
    tabla.push({ lugar: p.lugar, servicio: p.servicio_id, nuevo: 'sin punto: queda por revisar' });
    continue;
  }
  // Upata es otra ciudad (su propia zona): queda por revisar, no entra en Puerto Ordaz y San Félix.
  if (/upata/i.test(`${p.grupo ?? ''} ${p.lugar}`)) {
    tabla.push({
      lugar: p.lugar,
      servicio: p.servicio_id,
      nuevo: 'otra ciudad: queda por revisar',
    });
    continue;
  }
  const nuevo = redondeo5(p.precio * FACTOR[p.servicio_id]);
  const t = p.servicio_id === 'carro' ? carroNueva : tarifas.get('moto');
  const punto = { lat: p.lat, lng: p.lng };
  const calculado = tarifaDe(t, salida, punto);
  porLugar.set(`${p.lugar}|${p.servicio_id}`, nuevo);
  tabla.push({
    lugar: p.lugar,
    grupo: p.grupo,
    servicio: p.servicio_id,
    propuestaDivoox: p.precio / 100,
    tarifaHoy:
      tarifaDe(p.servicio_id === 'carro' ? carro : tarifas.get('moto'), salida, punto) / 100,
    nuevo: nuevo / 100,
    pagaElPasajero: Math.min(nuevo, calculado) / 100,
  });
  if (!APLICAR) continue;
  const ida = randomUUID();
  const vuelta = randomUUID();
  const radio = p.radio_km ?? 0.8;
  const insertar = (id, desde, desdeRadio, desdeNombre, hasta, hastaRadio, hastaNombre) =>
    sql(
      `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
         desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por,
         grupo, revisar)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        id,
        ZONA,
        p.servicio_id,
        p.moneda,
        desde.lat,
        desde.lng,
        desdeRadio,
        desdeNombre,
        hasta.lat,
        hasta.lng,
        hastaRadio,
        hastaNombre,
        nuevo,
        ACTOR,
        ACTOR,
        p.grupo,
      ],
    );
  await insertar(ida, salida, salida.radio_km, salida.nombre, punto, radio, p.lugar);
  await insertar(
    vuelta,
    punto,
    radio,
    p.lugar,
    salida,
    salida.radio_km,
    `${salida.nombre} · desde ${p.lugar}`,
  );
  await sql(
    `UPDATE tabulador_propuestas SET estado = 'aplicada', precio = ?, calculado = ?, ruta_id = ?, ruta_nueva = 1,
       precio_anterior = NULL, decidida_por = ?, decidida_en = datetime('now'),
       nota = ? WHERE id = ? AND estado IN ('pendiente', 'revisar')`,
    [
      nuevo,
      calculado,
      ida,
      ACTOR,
      `Aplicada con el precio del equipo (Richard, 2 dic 2026, por Gerencia): ${AUTORIZACION}`,
      p.id,
    ],
  );
  await sql(
    'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    [
      ACTOR,
      'tabulador.aprobar',
      `tabulador:${p.id}`,
      JSON.stringify({ precio: p.precio, estado: p.estado }),
      JSON.stringify({ precio: nuevo, calculado, ida, vuelta, autorizacion: AUTORIZACION }),
    ],
  );
}

// 3) La moto siempre más barata que el carro.
const caras = [...new Set(tabla.map((x) => x.lugar))].filter(
  (l) => (porLugar.get(`${l}|moto`) ?? 0) >= (porLugar.get(`${l}|carro`) ?? Infinity),
);
if (caras.length) throw new Error(`La moto no queda más barata en: ${caras.join(', ')}`);
if (APLICAR)
  await sql(
    'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    [
      ACTOR,
      'tabulador.aprobar_todas',
      `tabulador:${ZONA}`,
      null,
      JSON.stringify({
        aplicadas: tabla.filter((x) => typeof x.nuevo === 'number').length,
        autorizacion: AUTORIZACION,
      }),
    ],
  );
console.table(tabla);
console.log(APLICAR ? 'APLICADO en producción.' : 'Simulacro: no se escribió nada.');
