import { z } from 'zod';
import {
  type Cerca,
  type CercaDeServicio,
  type CercaRespuesta,
  CUADRO_GRUESO_GRADOS,
  PLAZAS_XL,
  PUNTOS_MAXIMOS_CERCA,
  type ServicioCerca,
  cotizarViaje,
  distanciaKm,
  minutosCerca,
  radioDeLaOferta,
  redondearPuntoCerca,
} from '@tumbite/compartido';
import { baseReal } from './agrupador';
import { comisionConductor, servicioFinancieroViaje } from './finanzas/conductor';
import { recordarPorBase, recordarVariosPorBase } from './recordarPorBase';
import {
  KM_MAXIMO_OFERTA,
  MINUTOS_UBICACION_VIGENTE,
  poderDelDespacho,
  reglasDeVehiculo,
} from './operaciones';
import { SQL_ZONA_INTERNA_DE_PRUEBA } from './pruebaSinReales';
import { leerRadioOferta } from './radioOferta';
import { esCuentaPrueba } from './rutas/cuentaPrueba';
import { filaATarifa, tarifaActiva } from './rutas/viajesPasajero';
import { sqlUbicacionSirve } from './telefonoVivo';

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026, diseño aprobado por Richard) — todos los países. Las motos y los
 * carros LIBRES cerca de un punto, antes de pedir. No hay una regla nueva: es la misma vista
 * (`conductores_elegibles`), la misma frescura de ubicación, la misma exclusión de ocupados y de quien
 * tiene una oferta sonando, las mismas reglas de vehículo (`reglasDeVehiculo`, con la categoría de
 * siempre), el mismo saldo para la comisión (`poderDelDespacho`) y el mismo tope de distancia que usa
 * el despacho (`candidatosParaOperacion`). El «Avísame» pregunta aquí también (`hayLibreCerca`).
 *
 * - Cuesta poco: UN viaje a la base para los dos servicios, por el índice de los conectados, guardado
 *   unos segundos por cuadro de unos 5,5 km (todos los que abren la app en ese cuadro comparten la
 *   lectura). Mirar no escribe nada ni llama a Google.
 * - Privado: el identificador del conductor solo se usa aquí dentro (para no contarse a uno mismo y
 *   para su saldo) y nunca sale. Con sesión sale el centro de un cuadro de unos 170 m (500 si hay uno
 *   solo); sin sesión, ningún punto. Los minutos salen siempre de ese mismo punto redondeado.
 * - El saldo: antes de saber el destino, la comisión del viaje más barato de la ciudad; con cotización,
 *   la de ese viaje. Lo que puede pagar cada conductor se recuerda un minuto, y solo se lee donde
 *   Divoox cobra comisión.
 */

/** Cuánto se guarda la lectura de un cuadro. */
export const MS_CUADRO_CERCA = 20_000;
/**
 * El cuadro de la memoria: 0,05 grados, unos 5,5 km. El tope de un viaje es de hasta 15 km, así que dos
 * vecinos leen casi los mismos conductores: con cuadros de un kilómetro, una ciudad pagaba la misma
 * lectura decenas de veces (medición en el candado C-CERCA-ANTES-DE-PEDIR).
 */
const LADO_MEMORIA = 0.05;
/** Del centro del cuadro a su esquina, en km: lo que se suma al recuadro para cubrir a cualquiera de adentro. */
const MARGEN_MEMORIA_KM = 4;
/** Tope de filas de una lectura (los más cercanos al centro del cuadro). */
const FILAS_MAXIMAS = 1000;

// ---------------------------------------------------------------- interruptor

export const CLAVE_CERCA = 'cerca_antes_de_pedir';
export const esquemaAjustesCerca = z.object({
  encendido: z.boolean(),
  /** Ciudades donde no se muestra. */
  zonasApagadas: z.array(z.string().min(1).max(64)).max(300),
});
export type AjustesCerca = z.infer<typeof esquemaAjustesCerca>;
export const AJUSTES_CERCA_DE_FABRICA: AjustesCerca = { encendido: true, zonasApagadas: [] };
const MS_AJUSTES = 60_000;

/** Lo guardado, leído y validado. Sin nada guardado: encendido. Ilegible: lo de fábrica, y se dice. */
export function ajustesCercaDeValor(valor: string | null | undefined): AjustesCerca {
  if (!valor) return AJUSTES_CERCA_DE_FABRICA;
  try {
    const r = esquemaAjustesCerca.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // Cae al aviso de abajo.
  }
  console.error('cerca: ajustes ilegibles, van los de fábrica');
  return AJUSTES_CERCA_DE_FABRICA;
}

const memoriaAjustes = new WeakMap<D1Database, { hasta: number; a: AjustesCerca }>();

/** Los ajustes vigentes: una lectura por minuto y servidor. */
export async function leerAjustesCerca(db: D1Database, ahora = Date.now()): Promise<AjustesCerca> {
  const g = memoriaAjustes.get(baseReal(db));
  if (g && g.hasta > ahora) return g.a;
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CERCA)
    .first<{ valor: string }>();
  const a = ajustesCercaDeValor(f?.valor);
  memoriaAjustes.set(baseReal(db), { hasta: ahora + MS_AJUSTES, a });
  return a;
}

/** Al guardar desde el panel: la siguiente consulta ya lee lo nuevo. */
export function olvidarAjustesCerca(db: D1Database) {
  memoriaAjustes.delete(baseReal(db));
}

// ---------------------------------------------------------------- la lectura

type Libre = { id: string; servicio: ServicioCerca; punto: { lat: number; lng: number } };
export type Cuadro = { libres: Libre[]; abiertos: string[] };

/** La lectura de los libres de un recuadro: exportada para que la prueba mire su plan. */
export const SQL_LIBRES_CERCA = `
  SELECT e.conductor_id AS id, e.servicio_id AS servicio, e.lat, e.lng
    FROM conductores_elegibles e
   WHERE e.servicio_id IN ('moto', 'carro') AND e.zona_id = ? AND e.lat IS NOT NULL
     AND ${sqlUbicacionSirve('e', 'e.conductor_id')}
     AND e.lat BETWEEN ? AND ? AND e.lng BETWEEN ? AND ?
     ${reglasDeVehiculo("'estandar'")}
     -- Libre de verdad, como en el despacho: sin viaje, pedido ni ruta, y sin una oferta sonando.
     AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = e.conductor_id)
     AND NOT EXISTS (SELECT 1 FROM ofertas_operacion o WHERE o.conductor_id = e.conductor_id AND o.estado = 'ofrecida')
     AND NOT EXISTS (SELECT 1 FROM ofertas f WHERE f.repartidor_id = e.conductor_id AND f.estado = 'ofrecida')
     -- C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: el de prueba en zona de prueba solo lo ve una cuenta de prueba.
     AND (? = 1 OR NOT EXISTS (
           SELECT 1 FROM usuarios d JOIN zonas zp ON zp.id = e.zona_id
            WHERE d.id = e.conductor_id AND d.es_prueba = 1 AND ${SQL_ZONA_INTERNA_DE_PRUEBA('zp')}))
   ORDER BY (e.lat - ?) * (e.lat - ?) + (e.lng - ?) * (e.lng - ?)
   LIMIT ${FILAS_MAXIMAS}`;

/** Moto y Carro que se pueden pedir en la ciudad (la misma regla de la vista; de prueba, aparte). */
const SQL_ABIERTOS = `
  SELECT s.id FROM servicios s
   WHERE s.id IN ('moto', 'carro') AND s.estado = 'disponible'
     AND EXISTS (SELECT 1 FROM servicios_implementados si WHERE si.servicio_id = s.id)
     AND (EXISTS (SELECT 1 FROM servicios_zona sz
                   WHERE sz.zona_id = ?1 AND sz.servicio_id = s.id AND sz.estado = 'disponible'
                     AND (sz.activo_desde IS NULL OR sz.activo_desde <= datetime('now'))
                     AND (sz.activo_hasta IS NULL OR sz.activo_hasta > datetime('now')))
          OR (?2 = 1
              AND EXISTS (SELECT 1 FROM servicios_prueba sp WHERE sp.servicio_id = s.id AND sp.zona_id = ?1)
              AND NOT EXISTS (SELECT 1 FROM servicios_zona sx
                               WHERE sx.zona_id = ?1 AND sx.servicio_id = s.id AND sx.estado = 'suspendido')))`;

/**
 * Si quien mira es una cuenta de prueba (`esCuentaPrueba`: las de revisión de las tiendas no cuentan):
 * ve los servicios abiertos solo para pruebas y a los conductores de prueba, como en el despacho. Se
 * recuerda un minuto: es una lectura por su llave.
 */
async function miraDePrueba(db: D1Database, usuarioId: string | null): Promise<boolean> {
  if (!usuarioId) return false;
  return recordarPorBase(db, `cerca-cuenta|${usuarioId}`, () => esCuentaPrueba(db, usuarioId));
}

async function leerCuadro(
  db: D1Database,
  p: {
    zonaId: string;
    centro: { lat: number; lng: number };
    km: number;
    dePrueba: boolean;
  },
): Promise<Cuadro> {
  const dLat = p.km / 111;
  const dLng = p.km / (111 * Math.max(0.1, Math.cos((p.centro.lat * Math.PI) / 180)));
  const [libres, abiertos] = await db.batch([
    db
      .prepare(SQL_LIBRES_CERCA)
      .bind(
        p.zonaId,
        `-${MINUTOS_UBICACION_VIGENTE} minutes`,
        p.centro.lat - dLat,
        p.centro.lat + dLat,
        p.centro.lng - dLng,
        p.centro.lng + dLng,
        PLAZAS_XL,
        p.dePrueba ? 1 : 0,
        p.centro.lat,
        p.centro.lat,
        p.centro.lng,
        p.centro.lng,
      ),
    db.prepare(SQL_ABIERTOS).bind(p.zonaId, p.dePrueba ? 1 : 0),
  ]);
  return {
    libres: (
      (libres?.results ?? []) as { id: string; servicio: string; lat: number; lng: number }[]
    ).map((f) => ({
      id: f.id,
      servicio: f.servicio === 'carro' ? 'carro' : 'moto',
      // La posición exacta no pasa de esta línea: ni siquiera queda en la memoria del servidor.
      punto: redondearPuntoCerca({ lat: Number(f.lat), lng: Number(f.lng) }),
    })),
    abiertos: ((abiertos?.results ?? []) as { id: string }[]).map((f) => f.id),
  };
}

// ---------------------------------------------------------------- el saldo para la comisión

type Comision = { monto: number; moneda: string };
type Zona = { id: string; pais: string };

/** Como en el despacho: si la política no se puede leer, no se frena a nadie, y queda dicho. */
async function comisionDe(
  db: D1Database,
  zona: Zona,
  servicio: ServicioCerca,
  moneda: string,
  valor: number,
): Promise<Comision> {
  const c = await comisionConductor(db, {
    servicio: servicioFinancieroViaje(servicio),
    pais: zona.pais,
    ciudad: zona.id,
    moneda,
    valor,
  }).catch((e: unknown) => {
    console.error('cerca: comisión', e);
    return null;
  });
  return { monto: c?.monto ?? 0, moneda };
}

/** La comisión más baja que se cobra en la ciudad: la del viaje más corto con la tarifa vigente. */
function comisionMinima(db: D1Database, zona: Zona, servicio: ServicioCerca) {
  return recordarPorBase(db, `cerca-comision|${zona.id}|${servicio}`, async () => {
    const f = await tarifaActiva(db, servicio, zona.id);
    if (!f) return null;
    const { total } = cotizarViaje(filaATarifa(f), { distanciaM: 0, duracionS: 0 });
    return comisionDe(db, zona, servicio, f.moneda, total);
  });
}

/** Las comisiones de las cotizaciones que mandó la app (solo las suyas y de esta ciudad). */
async function comisionesCotizadas(
  db: D1Database,
  zona: Zona,
  usuarioId: string | null | undefined,
  ids: readonly string[] | undefined,
): Promise<Map<string, Comision>> {
  if (!usuarioId || !ids?.length) return new Map();
  const pares = await recordarPorBase(
    db,
    `cerca-cotizaciones|${usuarioId}|${zona.id}|${[...ids].sort().join(',')}`,
    async () => {
      const { results } = await db
        .prepare(
          `SELECT servicio_id, total, moneda, desglose_json FROM cotizaciones_viaje
            WHERE id IN (SELECT value FROM json_each(?)) AND cliente_id = ? AND zona_id = ?`,
        )
        .bind(JSON.stringify(ids), usuarioId, zona.id)
        .all<{ servicio_id: string; total: number; moneda: string; desglose_json: string }>();
      return Promise.all(
        results
          .filter((f) => f.servicio_id === 'moto' || f.servicio_id === 'carro')
          .map(async (f): Promise<[string, Comision]> => {
            const d = JSON.parse(f.desglose_json) as {
              tarifaServicio?: number;
              puntosEspera?: { monto?: number };
            };
            const servicio = f.servicio_id === 'carro' ? 'carro' : 'moto';
            // La cuenta del despacho: sobre el precio sin la tarifa de servicio, menos lo que pagan los puntos.
            const c = await comisionDe(
              db,
              zona,
              servicio,
              f.moneda,
              f.total - (d.tarifaServicio ?? 0),
            );
            return [servicio, { ...c, monto: Math.max(0, c.monto - (d.puntosEspera?.monto ?? 0)) }];
          }),
      );
    },
  );
  return new Map(pares);
}

/** La base admite cien datos por consulta: el saldo se pide por tandas. */
const TANDA_SALDO = 90;

async function conSaldoPara(
  db: D1Database,
  zona: Zona,
  libres: Libre[],
  c: Comision | null,
): Promise<Libre[]> {
  if (!c || c.monto <= 0 || !libres.length) return libres;
  const poder = await recordarVariosPorBase(
    db,
    `cerca-poder|${zona.pais}|${c.moneda}`,
    libres.map((l) => l.id),
    async (faltan) => {
      const todos = new Map<string, number>();
      for (let i = 0; i < faltan.length; i += TANDA_SALDO)
        for (const [id, p] of await poderDelDespacho(
          db,
          faltan.slice(i, i + TANDA_SALDO),
          zona.pais,
          c.moneda,
        ))
          todos.set(id, p);
      return todos;
    },
  );
  return libres.filter((l) => (poder.get(l.id) ?? 0) >= c.monto);
}

// ---------------------------------------------------------------- lo que sale

type Consulta = {
  zona: Zona;
  lat: number;
  lng: number;
  /** Quien mira: si también conduce, no se cuenta a sí mismo (C-REPARTO-SIN-QUIEN-PIDE). */
  usuarioId?: string | null;
  /** Las cotizaciones que ya tiene en pantalla: con ellas la comisión es la de ese viaje. */
  cotizaciones?: readonly string[];
};
type Lectura = { abierto: boolean; libres: Libre[]; km: number };

/** Los libres de cada servicio a los que el despacho llegaría. `frescos`: sin la memoria de 20 s. */
async function libresAlrededor(
  db: D1Database,
  p: Consulta,
  servicios: readonly ServicioCerca[],
  frescos?: Map<string, Cuadro>,
): Promise<Map<ServicioCerca, Lectura>> {
  const cfg = await leerRadioOferta(db);
  // Sin destino no hay largo de viaje: el tope es el techo del servicio.
  const tope = (servicio: ServicioCerca) =>
    Math.min(
      KM_MAXIMO_OFERTA,
      radioDeLaOferta(cfg, { servicio, pais: p.zona.pais, kmViaje: null, minutosBuscando: 0 })
        .topeKm,
    );
  const celda = (n: number) => Math.floor(n / LADO_MEMORIA);
  const centro = {
    lat: (celda(p.lat) + 0.5) * LADO_MEMORIA,
    lng: (celda(p.lng) + 0.5) * LADO_MEMORIA,
  };
  const dePrueba = await miraDePrueba(db, p.usuarioId ?? null);
  const km = Math.max(tope('moto'), tope('carro')) + MARGEN_MEMORIA_KM;
  const llave = `cerca|${p.zona.id}|${celda(p.lat)}|${celda(p.lng)}|${dePrueba ? 1 : 0}`;
  const leer = () => leerCuadro(db, { zonaId: p.zona.id, centro, km, dePrueba });
  let cuadro = frescos?.get(llave);
  if (!cuadro) {
    cuadro = frescos
      ? await leer()
      : await recordarPorBase(db, llave, leer, Date.now(), MS_CUADRO_CERCA);
    frescos?.set(llave, cuadro);
  }
  const cotizadas = await comisionesCotizadas(db, p.zona, p.usuarioId, p.cotizaciones);
  const salida = new Map<ServicioCerca, Lectura>();
  for (const s of servicios) {
    const abierto = cuadro.abiertos.includes(s);
    const cerca = abierto
      ? cuadro.libres.filter(
          (l) =>
            l.servicio === s &&
            l.id !== (p.usuarioId ?? null) &&
            distanciaKm(l.punto, p) <= tope(s),
        )
      : [];
    const comision = cerca.length
      ? (cotizadas.get(s) ?? (await comisionMinima(db, p.zona, s)))
      : null;
    salida.set(s, {
      abierto,
      km: tope(s),
      libres: await conSaldoPara(db, p.zona, cerca, comision),
    });
  }
  return salida;
}

function resumir(
  l: Lectura,
  desde: { lat: number; lng: number },
  conSesion: boolean,
): CercaDeServicio {
  // Uno solo se podría seguir: su punto se agranda. Sin sesión se cuenta igual de grueso.
  const grueso = !conSesion || l.libres.length === 1;
  const dentro = l.libres
    .map(({ punto }) => (grueso ? redondearPuntoCerca(punto, CUADRO_GRUESO_GRADOS) : punto))
    .map((punto) => ({ punto, km: distanciaKm(punto, desde) }))
    .sort((a, b) => a.km - b.km);
  const vistos = new Map(dentro.map((d) => [`${d.punto.lat},${d.punto.lng}`, d.punto]));
  return {
    abierto: l.abierto,
    cuantos: dentro.length,
    minutos: dentro[0] ? minutosCerca(dentro[0].punto, desde) : null,
    // En orden de lugar, no de conductor ni de cercanía: la posición en la lista no dice quién es quién.
    puntos: conSesion
      ? [...vistos.values()]
          .slice(0, PUNTOS_MAXIMOS_CERCA)
          .sort((a, b) => a.lat - b.lat || a.lng - b.lng)
      : [],
  };
}

/** Las motos y los carros libres alrededor de un punto de una ciudad. */
export async function cercaAntesDePedir(db: D1Database, p: Consulta): Promise<CercaRespuesta> {
  const ajustes = await leerAjustesCerca(db);
  if (!ajustes.encendido || ajustes.zonasApagadas.includes(p.zona.id)) return { activo: false };
  const l = await libresAlrededor(db, p, ['moto', 'carro']);
  const uno = (s: ServicioCerca) => resumir(l.get(s)!, p, Boolean(p.usuarioId));
  const r: Cerca = { moto: uno('moto'), carro: uno('carro') };
  return { activo: true, ...r };
}

/**
 * ¿Hay uno libre de ese servicio, con la MISMA definición que ve la persona? Para el «Avísame»: no
 * depende del interruptor de la pantalla y lee la base en el momento (`frescos` junta las lecturas de
 * una misma vuelta del reloj).
 */
export async function hayLibreCerca(
  db: D1Database,
  p: Consulta & { servicio: ServicioCerca },
  frescos: Map<string, Cuadro>,
): Promise<boolean> {
  const l = await libresAlrededor(db, p, [p.servicio], frescos);
  return (l.get(p.servicio)?.libres.length ?? 0) > 0;
}
