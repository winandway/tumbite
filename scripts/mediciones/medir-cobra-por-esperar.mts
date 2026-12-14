// C-COBRA-POR-ESPERAR (14 dic 2026, Gerencia): cuántos puntos habría dado la regla nueva (la espera
// desde que el conductor acepta hasta que llega, con el tope de la llegada estimada) en los viajes de
// los últimos 7 días, en dólares, frente a lo que dio la regla vieja (la búsqueda de conductor).
// SOLO LECTURA: una consulta SELECT; si la base dijera que se escribió algo, se detiene.
// Uso: npx tsx scripts/mediciones/medir-cobra-por-esperar.mts [dias]
// La llave sale del llavero de esta computadora (Acceso para IA del sitio de producción); nunca del repo.
import { execFileSync } from 'node:child_process';
import {
  REGLA_ESPERA_PUNTOS,
  type ReglaEsperaPuntos,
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
  s: number | null;
  km: number | null;
  tarifa_json: string | null;
  activa: number | null;
  sin: number | null;
  ppm: number | null;
  pu: number | null;
  cu: number | null;
  tope: number | null;
  viejos: number | null;
};

const filas = await consultar<Fila>(`
  SELECT o.id,
         CAST(ROUND((julianday(COALESCE(v.llego_en, v.iniciado_en)) - julianday(v.asignado_en)) * 86400) AS INTEGER) AS s,
         (SELECT oo.km FROM ofertas_operacion oo
           WHERE oo.operacion_id = o.id AND oo.conductor_id = o.conductor_id AND oo.estado = 'aceptada') AS km,
         q.tarifa_json,
         r.activa, r.minutos_sin_puntos AS sin, r.puntos_por_minuto AS ppm, r.puntos_unidad AS pu,
         r.centavos_unidad AS cu, r.tope,
         (SELECT SUM(e.puntos) FROM espera_puntos e WHERE e.referencia = 'ganados:' || o.id) AS viejos
    FROM operaciones o
    JOIN viajes v ON v.operacion_id = o.id
    JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
    LEFT JOIN espera_puntos_regla_viaje r ON r.operacion_id = o.id
   WHERE v.estado = 'terminado'
     AND v.terminado_en >= datetime('now', '-${dias} days')
     AND q.moneda = 'USD'
     AND v.programado_para IS NULL
     AND o.tipo_operacion = 'viaje_pasajero'
     AND COALESCE(CAST(json_extract(q.desglose_json, '$.puntosEspera.servicio') AS INTEGER),
                  CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0) > 0`);

let puntos = 0;
let centavos = 0;
let conPuntos = 0;
let topados = 0;
let viejos = 0;
let viejosCentavos = 0;
for (const f of filas) {
  const regla: ReglaEsperaPuntos =
    f.activa == null
      ? REGLA_ESPERA_PUNTOS
      : {
          activa: Number(f.activa) === 1,
          minutosSinPuntos: Number(f.sin),
          puntosPorMinuto: Number(f.ppm),
          puntosUnidad: Number(f.pu),
          centavosUnidad: Number(f.cu),
          tope: Number(f.tope),
        };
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
  const p = puntosPorEspera(cuentan, regla);
  if (p > 0) conPuntos++;
  puntos += p;
  centavos += valorPuntosEspera(p, regla);
  const v = Math.max(0, Number(f.viejos ?? 0));
  viejos += v;
  viejosCentavos += valorPuntosEspera(v, regla);
}
const usd = (c: number) => (c / 100).toFixed(2);
console.log(
  JSON.stringify(
    {
      dias,
      viajesQueAplican: filas.length,
      reglaNueva: {
        viajesConPuntos: conPuntos,
        puntos,
        dolares: usd(centavos),
        viajesConTope: topados,
      },
      reglaVieja: { puntos: viejos, dolares: usd(viejosCentavos) },
    },
    null,
    2,
  ),
);
