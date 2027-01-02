/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard) — todos los países. Cuánto costarían los mapas de Google
 * este mes según NUESTROS contadores y la tarifa oficial. Es una ESTIMACIÓN y así se muestra siempre:
 * - Google reparte lo gratis por cuenta de facturación; aquí se supone que toda es de este sitio.
 * - No todo se cuenta (`SIN_CONTAR`): esas consultas no dejan contador, así que el cobro real puede
 *   ser mayor.
 * - Las sugerencias se cuentan por muestra (C-BUSCADOR-CUOTA) desde el 27 dic 2026.
 *
 * Tarifas leídas el 1 ene 2027 en https://developers.google.com/maps/billing-and-pricing/pricing
 */
export const TARIFAS_MAPAS_LEIDAS = '2027-01-01';

/** USD cada 1.000: [hasta 100.000, hasta 500.000, hasta 1.000.000, hasta 5.000.000, más]. */
type Escala = readonly [number, number, number, number, number];
const TRAMOS = [100_000, 500_000, 1_000_000, 5_000_000, Infinity] as const;

export type TipoMapa = 'rutas' | 'llegada' | 'sugerencias';
const TARIFAS: readonly {
  tipo: TipoMapa;
  contadores: readonly string[];
  gratis: number;
  escala: Escala;
}[] = [
  // Routes: Compute Routes Essentials (sin tráfico). Las dos comparten la misma tarifa y lo gratis.
  {
    tipo: 'rutas',
    contadores: ['rutas-calles', 'rutas-mapa'],
    gratis: 10_000,
    escala: [5, 4, 3, 1.5, 0.38],
  },
  // Routes: Compute Routes Pro (TRAFFIC_AWARE).
  {
    tipo: 'llegada',
    contadores: ['llegada-trafico'],
    gratis: 5_000,
    escala: [10, 8, 6, 3, 0.75],
  },
  // Places: Autocomplete Requests.
  {
    tipo: 'sugerencias',
    contadores: ['buscador-sugerencias'],
    gratis: 10_000,
    escala: [2.83, 2.27, 1.7, 0.85, 0.21],
  },
];

/** Lo que Google cobra y no deja contador propio (la pantalla lo dice junto a la estimación). */
export const SIN_CONTAR = ['punto_elegido', 'lugares_cercanos', 'mapas_web'] as const;

export type LineaMapa = { tipo: TipoMapa; cantidad: number; gratis: number; usd: number };

const redondear = (x: number) => Math.round(x * 10_000) / 10_000;

/** El costo de `n` consultas del mes: las gratis no se cobran y cada tramo lleva su precio. */
export function costoPorTramos(n: number, gratis: number, escala: Escala): number {
  let usd = 0;
  let desde = gratis;
  for (const [i, hasta] of TRAMOS.entries()) {
    if (n <= desde) break;
    usd += ((Math.min(n, hasta) - desde) / 1000) * (escala.at(i) ?? 0);
    desde = hasta;
  }
  return redondear(usd);
}

/** Las consultas del mes («2027-01») por contador, sumando la central y cada estado. Solo lee. */
export async function consultasDeMapas(
  bases: readonly D1Database[],
  mes: string,
): Promise<Map<string, number>> {
  const nombres = TARIFAS.flatMap((t) => t.contadores);
  const sql = nombres
    .map(
      (_, i) =>
        `SELECT '${nombres.at(i)}' AS c, COALESCE(SUM(n), 0) AS n FROM contadores WHERE clave >= ?${i + 1} || '-01' AND clave <= ?${i + 1} || '-31'`,
    )
    .join(' UNION ALL ');
  const total = new Map<string, number>();
  for (const { results } of await Promise.all(
    bases.map((db) =>
      db
        .prepare(sql)
        .bind(...nombres.map((n) => `${n}:${mes}`))
        .all<{ c: string; n: number }>(),
    ),
  ))
    for (const f of results) total.set(f.c, (total.get(f.c) ?? 0) + Number(f.n));
  return total;
}

export function estimarMapas(consultas: ReadonlyMap<string, number>): {
  usd: number;
  lineas: LineaMapa[];
} {
  const lineas = TARIFAS.map((t) => {
    const cantidad = t.contadores.reduce((s, c) => s + (consultas.get(c) ?? 0), 0);
    return {
      tipo: t.tipo,
      cantidad,
      gratis: t.gratis,
      usd: costoPorTramos(cantidad, t.gratis, t.escala),
    };
  });
  return { usd: redondear(lineas.reduce((s, l) => s + l.usd, 0)), lineas };
}
