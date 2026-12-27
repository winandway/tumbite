import { sqlLimiteCredito } from './creditoConductor';
import { sqlGanancias } from './retirable';
import { sqlAptos } from './aprobadosNoElegibles';
import { comisionTipicaComida } from './internacional/cobroDirecto';
import { leerConfigPais } from './internacional/paises';
import { comisionTipicaMoto } from './rutas/viajesPasajero';
import { sqlHayCartaEnZona } from './servicioSinOferta';

/**
 * C-KYC-UN-SOLO-LUGAR (6 dic 2026, Richard: «en "Aprobados" hay gente que no puede trabajar… muy
 * confuso») — todos los países. LA ÚNICA regla de «puede trabajar»: la usan la luz de la ficha
 * (`barraActivacion`: «Puede trabajar» / «Todavía no puede trabajar»), las pestañas de Verificaciones
 * («Pueden trabajar» y «No pueden trabajar todavía») y sus contadores. Un filtro nunca contradice la
 * ficha porque los dos preguntan aquí.
 *
 * Puede trabajar = el reparto le daría algún servicio con solo abrir Driver y conectarse:
 * 1. la MISMA vista del reparto (`conductores_elegibles`) sin «conectado» (`sqlAptos`); desde
 *    C-CARA-PARA-TRABAJAR (12 dic 2026) esa vista exige la foto de la cara donde el país la pide
 *    para empezar, así que la luz ya no dice «Puede trabajar» a quien Driver no deja conectarse;
 * 2. donde rige el prepago, saldo para la comisión de un viaje típico en los servicios que lo piden
 *    (C-BARRA-SALDO / C-SALDO-OFERTAS: el reparto salta a quien no le alcanza), y
 * 3. Comida solo cuenta si en su ciudad hay un comercio aprobado con carta (C-SERVICIO-SIN-OFERTA: sin
 *    comercios no llega ningún pedido ni se deja conectar a Comida). Antes, con saldo cero y Comida
 *    abierta en una ciudad sin comercios, la ficha decía «Puede trabajar · Con Comida».
 *
 * Solo LEE (mirar no escribe), por lotes: una lectura de la vista para todos, una del saldo para todos,
 * una de los comercios para quienes recibirían Comida y la comisión una vez por ciudad. Nunca una
 * lectura por persona.
 */

/** Los servicios que se reparten como operación (viaje o envío): ahí el saldo prepago frena la oferta. */
export const SERVICIOS_CON_SALDO: ReadonlySet<string> = new Set([
  'moto',
  'carro',
  'envios',
  'carga',
  // C-MOTOCARGA (13 dic 2026).
  'motocarga',
  // C-MOTOCARRO (13 dic 2026).
  'motocarro',
]);

/**
 * La comisión típica que tiene que cubrir el saldo prepago del conductor en su ciudad: la de un viaje
 * de Moto (o Carro) y, donde se cobra comida en efectivo o transferencia, la de un pedido. 0 si no rige
 * el prepago. La misma cuenta para `queTeFalta` (Driver y la barra) y para las listas.
 */
export async function comisionPrepago(
  db: D1Database,
  zona: { id: string; pais: string; moneda: string },
): Promise<number> {
  const cfg = await leerConfigPais(db, zona.pais);
  return Math.max(
    await comisionTipicaMoto(db, zona).catch(() => 0),
    cfg.efectivoActivo || cfg.transferenciaRepartidorActiva
      ? await comisionTipicaComida(db, zona.pais, zona.moneda).catch(() => 0)
      : 0,
  );
}

/** ¿Le falta saldo para la comisión? Pura: la misma comparación en todos lados. */
export const leFaltaSaldo = (saldo: number, comision: number) => comision > 0 && saldo < comision;

/**
 * Lo que recibe de verdad: lo que el reparto le daría, sin los servicios que piden saldo si le falta
 * y sin Comida si en su ciudad no hay ningún comercio aprobado.
 */
export const serviciosQueRecibe = (
  aptos: readonly string[],
  sinSaldo: boolean,
  sinComercios = false,
): string[] =>
  aptos.filter(
    (s) => !(sinSaldo && SERVICIOS_CON_SALDO.has(s)) && !(sinComercios && s === 'comida'),
  );

export type Veredicto = {
  /** Lo que el reparto le daría con solo conectarse (la vista, sin mirar el saldo). */
  aptos: string[];
  /** Lo que recibe de verdad (sin los servicios con saldo si no le alcanza). Vacío = no puede. */
  servicios: string[];
  sinSaldo: boolean;
  /** Los servicios que el reparto le daría y hoy NO recibe porque no le alcanza el saldo. */
  noRecibe: string[];
  /** Comida abierta para él, pero en su ciudad ningún comercio aprobado tiene carta todavía. */
  sinComercios: boolean;
};

export const VACIO: Veredicto = {
  aptos: [],
  servicios: [],
  sinSaldo: false,
  noRecibe: [],
  sinComercios: false,
};

/** El veredicto de varios conductores a la vez (tres lecturas como mucho, más una por ciudad). */
export async function veredictosTrabajo(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, Veredicto>> {
  const lista = [...new Set(ids)];
  const salida = new Map<string, Veredicto>();
  if (!lista.length) return salida;
  const { results } = await db
    .prepare(
      `WITH pg AS MATERIALIZED (SELECT value AS id FROM json_each(?))
       SELECT DISTINCT conductor_id, servicio_id FROM (${sqlAptos(undefined, 'pg')})
        ORDER BY conductor_id, servicio_id`,
    )
    .bind(JSON.stringify(lista))
    .all<{ conductor_id: string; servicio_id: string }>();
  const aptos = new Map<string, string[]>();
  for (const r of results)
    aptos.set(r.conductor_id, [...(aptos.get(r.conductor_id) ?? []), r.servicio_id]);
  // El saldo solo importa a quien recibiría algún servicio que lo pide.
  const conSaldo = [...aptos.entries()]
    .filter(([, s]) => s.some((x) => SERVICIOS_CON_SALDO.has(x)))
    .map(([id]) => id);
  const sinSaldo = new Set<string>();
  if (conSaldo.length) {
    const { results: filas } = await db
      .prepare(
        `WITH pg AS MATERIALIZED (SELECT value AS id FROM json_each(?))
         SELECT d.usuario_id AS id, d.zona_id AS zona, z.pais, z.moneda,
                -- C-CREDITO-CONDUCTOR: lo que puede usar para la comisión = saldo + ganancias + crédito
                -- (la misma cuenta que el reparto y que al aceptar).
                (SELECT COALESCE(SUM(l.monto), 0) FROM libro l
                  WHERE l.cuenta_id = d.usuario_id AND l.bolsillo = 'prepago'
                    AND l.pais = z.pais AND l.moneda = z.moneda)
                + MAX(0, ${sqlGanancias('d.usuario_id')}) + ${sqlLimiteCredito('d.usuario_id')} AS saldo
           FROM pg CROSS JOIN repartidores d ON d.usuario_id = pg.id
           JOIN zonas z ON z.id = d.zona_id`,
      )
      .bind(JSON.stringify(conSaldo))
      .all<{ id: string; zona: string; pais: string; moneda: string; saldo: number }>();
    const comisiones = new Map<string, number>();
    for (const f of filas) {
      const llave = `${f.zona}|${f.pais}|${f.moneda}`;
      if (!comisiones.has(llave))
        comisiones.set(
          llave,
          await comisionPrepago(db, { id: f.zona, pais: f.pais, moneda: f.moneda }),
        );
      if (leFaltaSaldo(Number(f.saldo ?? 0), comisiones.get(llave) ?? 0)) sinSaldo.add(f.id);
    }
  }
  // Comida solo cuenta donde algún comercio aprobado de su ciudad ya tiene carta (C-COMIDA-CON-CARTA, la
  // misma regla con que Driver dibuja su tarjeta). Una lectura para todos.
  const conComida = [...aptos.entries()].filter(([, s]) => s.includes('comida')).map(([id]) => id);
  const conComercios = new Set<string>();
  if (conComida.length) {
    const { results: filas } = await db
      .prepare(
        `WITH pg AS MATERIALIZED (SELECT value AS id FROM json_each(?))
         SELECT d.usuario_id AS id FROM pg CROSS JOIN repartidores d ON d.usuario_id = pg.id
          WHERE ${sqlHayCartaEnZona('d.zona_id')}`,
      )
      .bind(JSON.stringify(conComida))
      .all<{ id: string }>();
    for (const f of filas) conComercios.add(f.id);
  }
  for (const id of lista) {
    const a = aptos.get(id);
    if (!a) {
      salida.set(id, VACIO);
      continue;
    }
    const falta = sinSaldo.has(id);
    const sinComercios = a.includes('comida') && !conComercios.has(id);
    salida.set(id, {
      aptos: a,
      servicios: serviciosQueRecibe(a, falta, sinComercios),
      sinSaldo: falta,
      noRecibe: falta ? a.filter((s) => SERVICIOS_CON_SALDO.has(s)) : [],
      sinComercios,
    });
  }
  return salida;
}

/** El veredicto de UNO (la ficha y la barra). */
export async function veredictoTrabajo(db: D1Database, id: string): Promise<Veredicto> {
  return (await veredictosTrabajo(db, [id])).get(id) ?? VACIO;
}

/**
 * Quiénes de los conductores con su identidad aprobada pueden trabajar hoy: la lista (en JSON) que usan
 * las pestañas de Verificaciones y sus contadores. Se guarda 20 s por base (el panel mira a menudo) y
 * se olvida al decidir algo en Verificaciones.
 */
const MS_MEMORIA = 20_000;
let memoria: { db: D1Database; en: number; lista: string } | null = null;
export const olvidarQuienesPuedenTrabajar = () => {
  memoria = null;
};
export async function quienesPuedenTrabajar(db: D1Database, ahora = Date.now()): Promise<string> {
  // El RESULTADO (nunca una promesa compartida, C-SIN-PROMESA-COMPARTIDA).
  if (memoria && memoria.db === db && ahora - memoria.en < MS_MEMORIA) return memoria.lista;
  const { results } = await db
    .prepare(
      `SELECT k.usuario_id AS id FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
        WHERE k.estado = 'aprobado' AND u.rol = 'repartidor'`,
    )
    .all<{ id: string }>();
  const v = await veredictosTrabajo(
    db,
    results.map((r) => r.id),
  );
  const lista = JSON.stringify(
    [...v.entries()].filter(([, x]) => x.servicios.length).map(([id]) => id),
  );
  memoria = { db, en: ahora, lista };
  return lista;
}
