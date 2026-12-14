// C-COBRA-POR-ESPERAR (14 dic 2026, Gerencia): cuánto habría pagado la DECISIÓN FINAL de Richard (la
// espera desde que el conductor acepta hasta que llega, con el tope de la llegada estimada; 10 minutos
// sin pagar, 2 centavos cada minuto desde el 11, hasta 10 minutos por viaje; solo con «Llegué» por GPS
// en el punto; tope por ciudad del 50 % de su Servicio Divoox) en los viajes de los últimos 7 días, en
// dólares, frente a lo que se cobró de Servicio Divoox en esos mismos días.
// SOLO LECTURA: una consulta SELECT; si la base dijera que se escribió algo, se detiene.
// Uso: npx tsx scripts/mediciones/medir-cobra-por-esperar.mts [dias]
// La llave sale del llavero de esta computadora (Acceso para IA del sitio de producción); nunca del repo.
import { execFileSync } from 'node:child_process';
import {
  PRESUPUESTO_ESPERA,
  REGLA_ESPERA_PUNTOS,
  puntosPorEspera,
  segundosEsperaQueCuentan,
  valorPuntosEspera,
} from '../../packages/compartido/src/esperaPuntos';
import { segundosPorKm } from '../../packages/compartido/src/tiemposOperacion';

const dias = Math.max(1, Math.min(60, Number(process.argv[2] ?? 7)));
const llave = (() => {
  for (const op of ['-s', '-a']) {
    try {
      return execFileSync(
        'security',
        ['find-generic-password', op, 'yadominios-llave-ia-tumbite', '-w'],
        {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        },
      ).trim();
    } catch {
      /* la otra forma */
    }
  }
  throw new Error('No está la llave de producción en el llavero.');
})();

async function consultar<T>(sql: string): Promise<T[]> {
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json' },
    body: JSON.stringify({ sql }),
  });
  const d = (await r.json()) as {
    ok: boolean;
    mensaje?: string;
    resultado: { rowsWritten: number; results: T[] };
  };
  if (!d.ok) throw new Error(d.mensaje ?? 'consulta fallida');
  if (d.resultado.rowsWritten !== 0) throw new Error('la consulta escribió: se detiene');
  return d.resultado.results;
}

type Fila = {
  id: string;
  zona: string;
  s: number | null;
  km: number | null;
  tarifa_json: string | null;
  servicio: number | null;
  gps: number;
};

const filas = await consultar<Fila>(`
  SELECT o.id, q.zona_id AS zona,
         CAST(ROUND((julianday(COALESCE(v.llego_en, v.iniciado_en)) - julianday(v.asignado_en)) * 86400) AS INTEGER) AS s,
         (SELECT oo.km FROM ofertas_operacion oo
           WHERE oo.operacion_id = o.id AND oo.conductor_id = o.conductor_id AND oo.estado = 'aceptada') AS km,
         q.tarifa_json,
         COALESCE(CAST(json_extract(q.desglose_json, '$.puntosEspera.servicio') AS INTEGER),
                  CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0) AS servicio,
         EXISTS (SELECT 1 FROM llegadas_viaje l WHERE l.operacion_id = o.id AND l.lejos = 0) AS gps
    FROM operaciones o
    JOIN viajes v ON v.operacion_id = o.id
    JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
   WHERE v.estado = 'terminado'
     AND v.terminado_en >= datetime('now', '-${dias} days')
     AND q.moneda = 'USD'
     AND v.programado_para IS NULL
     AND o.tipo_operacion = 'viaje_pasajero'
     AND COALESCE(CAST(json_extract(q.desglose_json, '$.puntosEspera.servicio') AS INTEGER),
                  CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0) > 0`);

// El Servicio Divoox de cada ciudad: en estos días, en los últimos 30 (el primer mes de la promoción) y
// en el mes anterior completo.
const servicio = await consultar<{ zona: string; dias: number; d30: number; mesAnterior: number }>(`
  SELECT q.zona_id AS zona,
         SUM(CASE WHEN v.terminado_en >= datetime('now', '-${dias} days') THEN s ELSE 0 END) AS dias,
         SUM(CASE WHEN v.terminado_en >= datetime('now', '-${PRESUPUESTO_ESPERA.diasPrimerMes} days') THEN s ELSE 0 END) AS d30,
         SUM(CASE WHEN v.terminado_en >= datetime('now', 'start of month', '-1 month')
                   AND v.terminado_en < datetime('now', 'start of month') THEN s ELSE 0 END) AS mesAnterior
    FROM (SELECT v.*, MAX(0, COALESCE(CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0)) AS s, v.cotizacion_id AS cid
            FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id) v
    JOIN cotizaciones_viaje q ON q.id = v.cid
   WHERE v.estado = 'terminado' AND q.moneda = 'USD'
     AND v.terminado_en >= datetime('now', '-60 days')
   GROUP BY q.zona_id`);

const r = REGLA_ESPERA_PUNTOS;
type Ciudad = {
  viajes: number;
  masDe10: number;
  sinGps: number;
  minutos: number;
  centavos: number;
  centavosConTope: number;
  topePrimerMes: number;
  servicioDias: number;
};
const ciudades = new Map<string, Ciudad>();
let topados = 0;
for (const f of filas) {
  const z =
    ciudades.get(f.zona) ??
    ({
      viajes: 0,
      masDe10: 0,
      sinGps: 0,
      minutos: 0,
      centavos: 0,
      centavosConTope: 0,
      topePrimerMes: 0,
      servicioDias: 0,
    } satisfies Ciudad);
  ciudades.set(f.zona, z);
  let tarifa = { factorCallePb: 13_000, velocidadKmh: 24 };
  try {
    const t = JSON.parse(f.tarifa_json ?? '{}') as Partial<typeof tarifa>;
    tarifa = {
      factorCallePb: Number(t.factorCallePb ?? 13_000),
      velocidadKmh: Number(t.velocidadKmh ?? 24),
    };
  } catch {
    /* tarifa de fábrica */
  }
  const eta = f.km == null ? null : segundosPorKm(Number(f.km), tarifa);
  const s = Math.max(0, Number(f.s ?? 0));
  const cuentan = segundosEsperaQueCuentan(s, eta);
  if (cuentan < s) topados++;
  const m = puntosPorEspera(cuentan, r);
  z.viajes++;
  if (s > 600) z.masDe10++;
  if (m > 0 && Number(f.gps) !== 1) {
    z.sinGps++;
    continue;
  }
  z.minutos += m;
  z.centavos += valorPuntosEspera(m, r);
}
const usd = (c: number) => (c / 100).toFixed(2);
let total = { viajes: 0, minutos: 0, centavos: 0, conTope: 0, servicio: 0, masDe10: 0, sinGps: 0 };
const porCiudad = new Map<string, unknown>();
for (const [zona, z] of ciudades) {
  const sv = servicio.find((x) => x.zona === zona);
  z.servicioDias = Number(sv?.dias ?? 0);
  // La promoción es nueva en todas las ciudades: el primer mes, el tope sale de los últimos 30 días.
  z.topePrimerMes = Math.floor((Number(sv?.d30 ?? 0) * PRESUPUESTO_ESPERA.porcentajePb) / 10_000);
  z.centavosConTope = Math.min(z.centavos, z.topePrimerMes);
  total = {
    viajes: total.viajes + z.viajes,
    minutos: total.minutos + z.minutos,
    centavos: total.centavos + z.centavos,
    conTope: total.conTope + z.centavosConTope,
    servicio: total.servicio + z.servicioDias,
    masDe10: total.masDe10 + z.masDe10,
    sinGps: total.sinGps + z.sinGps,
  };
  porCiudad.set(zona, {
    viajes: z.viajes,
    tardaronMasDe10: z.masDe10,
    sinLlegueGps: z.sinGps,
    minutosPagados: z.minutos,
    dolares: usd(z.centavos),
    servicioCobrado: usd(z.servicioDias),
    topeDelMes: usd(z.topePrimerMes),
    mesAnteriorServicio: usd(Number(sv?.mesAnterior ?? 0)),
  });
}
console.log(
  JSON.stringify(
    {
      dias,
      viajesQueAplican: total.viajes,
      tardaronMasDe10: total.masDe10,
      sinLlegueGps: total.sinGps,
      viajesConTopeDeLlegada: topados,
      minutosPagados: total.minutos,
      dolares: usd(total.centavos),
      dolaresConTopeDeCiudad: usd(total.conTope),
      servicioCobrado: usd(total.servicio),
      porcentajeDelServicio:
        total.servicio > 0 ? ((total.centavos * 100) / total.servicio).toFixed(1) : null,
      porCiudad: Object.fromEntries(porCiudad),
    },
    null,
    2,
  ),
);
