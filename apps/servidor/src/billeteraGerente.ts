import { comisionBpDe, comisionDe, cortesLocales, sumasDesde, zonaHorariaDe } from './agentesCaja';
import { billeteraVentas } from './billeteraVentas';
import {
  CLAVE_ULTIMA_SEMANA,
  type FilaCargo,
  calcularVentana,
  leerPorcentajes,
  liquidacionesDe,
  horaDeZona,
  masDias,
  porcentajesDelCargo,
  semanaDe,
  ventanaSemana,
} from './gerentesZona';
import { reglasSaldoDe } from './saldoPrepagoGerente';
import { tasaVigente } from './rutas/tasasReferencia';

/**
 * C-BILLETERA-GANANCIAS (14 dic 2026, Richard por Gerencia, tras la captura de Yuswaldo: «ya tenía
 * unos 2,11 USD ganados y desaparecieron») — todos los países.
 *
 * La causa: la semana del Gerente de Zona se corta el lunes a las 00:00 UTC (en Venezuela, el domingo
 * a las 8 de la noche) y la liquidación la escribe el reloj en su siguiente vuelta de la hora. En ese
 * rato la semana cerrada no salía en ninguna parte: «esta semana» ya era la nueva y la liquidación
 * todavía no existía. El dinero nunca se perdió; la pantalla lo escondía.
 *
 * El arreglo: la billetera suma TODO lo ganado y no pagado, sin cortes de semana. Lo liquidado «por
 * pagar», las semanas cerradas que el reloj todavía no liquidó (calculadas con la MISMA cuenta de la
 * liquidación) y la semana en curso. Con el 10 % de la venta de saldo de su caja en el mismo lugar.
 * Es una lectura: nada aquí escribe; la liquidación sigue siendo la del reloj.
 */

export type EstadoBilletera = 'en_curso' | 'calculando' | 'por_pagar' | 'pagada';

export type FilaBilletera = {
  id: string | null;
  /** El lunes de la semana (la del Gerente en UTC; la de la caja en hora de su ciudad). */
  semana: string;
  moneda: string;
  /** «equipo»: lo que Divoox gana con su equipo (y sus comercios). «venta»: el % del saldo vendido. */
  origen: 'equipo' | 'venta';
  total: number;
  estado: EstadoBilletera;
  pagadaEn: string | null;
  /** «sumada a tu saldo para vender» u otra forma en que se pagó. */
  referencia: string | null;
};

type Suma = { moneda: string; total: number };

const sumar = (filas: FilaBilletera[]): Suma[] => {
  const m = new Map<string, number>();
  for (const f of filas) m.set(f.moneda, (m.get(f.moneda) ?? 0) + f.total);
  return [...m.entries()]
    .filter(([, t]) => t !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([moneda, total]) => ({ moneda, total }));
};

/** Lo del equipo: liquidado, cerrado sin liquidar y en curso. */
async function partesEquipo(db: D1Database, g: FilaCargo, ahora: Date): Promise<FilaBilletera[]> {
  const p = await leerPorcentajes(db);
  const liquidadas = await liquidacionesDe(db, g.id, 500);
  const filas: FilaBilletera[] = liquidadas.map((l) => ({
    id: l.id,
    semana: l.semana,
    moneda: l.moneda,
    origen: 'equipo',
    total: l.total,
    estado: l.estado,
    pagadaEn: l.pagadaEn,
    referencia: l.referenciaPago,
  }));
  const ya = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_ULTIMA_SEMANA)
    .first<{ valor: string }>();
  const tz = await horaDeZona(db, g.zona_id);
  const actual = semanaDe(ahora, tz);
  // Solo la semana recién cerrada: es la que el reloj liquida (el lunes, cuando ya terminó en todas las
  // ciudades; antes, en ese hueco, no salía en ninguna parte). Ya liquidada, se cuenta la de la base.
  const pasada = masDias(actual, -7);
  const liquidadaYa = (ya?.valor ?? '') >= pasada || liquidadas.some((l) => l.semana === pasada);
  if (!liquidadaYa) {
    const { desde, hasta } = ventanaSemana(g, pasada, p, tz, ahora);
    for (const l of await calcularVentana(db, g, desde, hasta, p))
      if (l.total !== 0)
        filas.push({
          id: null,
          semana: pasada,
          moneda: l.moneda,
          origen: 'equipo',
          total: l.total,
          estado: 'calculando',
          pagadaEn: null,
          referencia: null,
        });
  }
  if (!g.fin_en) {
    const { desde, hasta } = ventanaSemana(g, actual, p, tz, ahora);
    for (const l of await calcularVentana(db, g, desde, hasta, p))
      if (l.total !== 0)
        filas.push({
          id: null,
          semana: actual,
          moneda: l.moneda,
          origen: 'equipo',
          total: l.total,
          estado: 'en_curso',
          pagadaEn: null,
          referencia: null,
        });
  }
  return filas;
}

/** Su Punto Divoox de esa zona (el del cargo): de ahí sale el % de la venta de saldo. */
async function agenteDelCargo(db: D1Database, g: FilaCargo) {
  return db
    .prepare(
      `SELECT id FROM agentes WHERE usuario_id = ? AND zona_id = ? ORDER BY creado_en LIMIT 1`,
    )
    .bind(g.usuario_id, g.zona_id)
    .first<{ id: string }>();
}

/** El % de la venta de saldo: las semanas de su caja y lo que va de la actual (hora de su ciudad). */
async function partesVenta(
  db: D1Database,
  g: FilaCargo,
  agenteId: string,
  ahora: Date,
): Promise<FilaBilletera[]> {
  const { results } = await db
    .prepare(
      `SELECT id, semana, comision, estado, referencia, pagada_en FROM agente_liquidaciones
        WHERE agente_id = ? AND comision <> 0 ORDER BY semana DESC LIMIT 500`,
    )
    .bind(agenteId)
    .all<{
      id: string;
      semana: string;
      comision: number;
      estado: string;
      referencia: string | null;
      pagada_en: string | null;
    }>();
  const filas: FilaBilletera[] = results.map((r) => ({
    id: r.id,
    semana: r.semana,
    moneda: 'USD',
    origen: 'venta',
    total: Number(r.comision),
    estado: r.estado === 'pagada' ? 'pagada' : 'por_pagar',
    pagadaEn: r.pagada_en,
    referencia: r.referencia,
  }));
  const reglas = await reglasSaldoDe(db, agenteId);
  // Con descuento al cargar ya la recibió: la semana no genera comisión.
  if (reglas.prepago && reglas.modo === 'descuento_carga') return filas;
  const c = cortesLocales(await zonaHorariaDe(db, g.zona_id), ahora);
  const bp = await comisionBpDe(db, agenteId);
  const tenidas = new Set(results.map((r) => r.semana));
  const tramos: [string, string, string | undefined, EstadoBilletera][] = [
    [c.lunes, c.desdeSemana, undefined, 'en_curso'],
  ];
  if (!tenidas.has(c.semanaPasada.lunes))
    tramos.push([c.semanaPasada.lunes, c.semanaPasada.desde, c.semanaPasada.hasta, 'calculando']);
  for (const [semana, desde, hasta, estado] of tramos) {
    const s = await sumasDesde(db, agenteId, desde, hasta);
    const total = comisionDe(s.vendido, bp);
    if (total > 0)
      filas.push({
        id: null,
        semana,
        moneda: 'USD',
        origen: 'venta',
        total,
        estado,
        pagadaEn: null,
        referencia: null,
      });
  }
  return filas;
}

const ORDEN_ESTADO: Record<EstadoBilletera, number> = {
  en_curso: 0,
  calculando: 1,
  por_pagar: 2,
  pagada: 3,
};

export async function billeteraGerente(db: D1Database, g: FilaCargo, ahora = new Date()) {
  const agente = await agenteDelCargo(db, g);
  const pg = await porcentajesDelCargo(db, g, await leerPorcentajes(db));
  const [equipo, venta, ventas] = await Promise.all([
    partesEquipo(db, g, ahora),
    agente ? partesVenta(db, g, agente.id, ahora) : Promise.resolve([] as FilaBilletera[]),
    agente ? billeteraVentas(db, agente.id) : Promise.resolve(null),
  ]);
  const todas = [...equipo, ...venta];
  const sinPagar = todas.filter((f) => f.estado !== 'pagada');
  const meses = new Map<string, { mes: string; moneda: string; venta: number; equipo: number }>();
  for (const f of todas) {
    const clave = `${f.semana.slice(0, 7)}|${f.moneda}`;
    const m = meses.get(clave) ?? {
      mes: f.semana.slice(0, 7),
      moneda: f.moneda,
      venta: 0,
      equipo: 0,
    };
    if (f.origen === 'venta') m.venta += f.total;
    else m.equipo += f.total;
    meses.set(clave, m);
  }
  return {
    /** Lo grande de arriba: todo lo ganado y no pagado, sin cortes de semana. */
    porCobrar: sumar(sinPagar),
    enCurso: sumar(todas.filter((f) => f.estado === 'en_curso')),
    porPagar: sumar(todas.filter((f) => f.estado === 'por_pagar' || f.estado === 'calculando')),
    cobrado: sumar(todas.filter((f) => f.estado === 'pagada')),
    ganado: sumar(todas),
    meses: [...meses.values()]
      .filter((m) => m.venta !== 0 || m.equipo !== 0)
      .sort((a, b) => (a.mes === b.mes ? a.moneda.localeCompare(b.moneda) : a.mes < b.mes ? 1 : -1))
      .map((m) => ({ ...m, total: m.venta + m.equipo })),
    historial: todas
      .sort((a, b) =>
        a.semana === b.semana
          ? ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] || a.origen.localeCompare(b.origen)
          : a.semana < b.semana
            ? 1
            : -1,
      )
      .slice(0, 60),
    /** Sus porcentajes, para decirlos al lado de cada parte. */
    pctVenta: pg.saldo,
    pctEquipo: pg.equipo,
    /** El dinero de sus ventas de saldo (C-BILLETERA-GERENTE), con el detalle venta por venta. */
    ventas,
    /** La tasa BCV del día de su país, para decir cada total en bolívares (solo donde los hay). */
    tasa: await tasaDelCargo(db, g.zona_id),
  };
}

async function tasaDelCargo(db: D1Database, zonaId: string) {
  const z = await db
    .prepare('SELECT pais FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ pais: string }>();
  const t = z ? await tasaVigente(db, z.pais) : null;
  return t ? { tasa: t.tasa, fecha: t.fecha } : null;
}

export type BilleteraGerente = Awaited<ReturnType<typeof billeteraGerente>>;
