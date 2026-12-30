import { z } from 'zod';
import {
  type Cerca,
  type CercaDeServicio,
  type CercaRespuesta,
  PUNTOS_MAXIMOS_CERCA,
  type ServicioCerca,
  distanciaKm,
  minutosCerca,
  radioDeLaOferta,
  redondearPuntoCerca,
} from '@tumbite/compartido';
import { baseReal } from './agrupador';
import { recordarPorBase } from './recordarPorBase';
import { KM_MAXIMO_OFERTA, MINUTOS_UBICACION_VIGENTE } from './operaciones';
import { SQL_ZONA_INTERNA_DE_PRUEBA } from './pruebaSinReales';
import { leerRadioOferta } from './radioOferta';
import { sqlUbicacionSirve } from './telefonoVivo';

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026, diseño aprobado por Richard) — todos los países. Las motos y los
 * carros LIBRES cerca de un punto, antes de pedir. No hay una regla nueva: es la misma vista
 * (`conductores_elegibles`), la misma frescura de ubicación, la misma exclusión de ocupados y de quien
 * tiene una oferta sonando, y el mismo tope de distancia que usa el despacho (`candidatosParaOperacion`).
 *
 * - Cuesta poco: UN viaje a la base para los dos servicios, por el índice de los conectados, guardado
 *   unos segundos por cuadro de cerca de un kilómetro (todos los que abren la app en ese cuadro
 *   comparten la lectura). Mirar no escribe nada ni llama a Google.
 * - Privado: el identificador del conductor solo se usa aquí dentro (para no contarse a uno mismo) y
 *   nunca sale. Lo que sale es el centro de un cuadro de unos 170 m, y los minutos salen de ahí.
 * - Límite conocido: no se mira si el conductor tiene saldo para la comisión, porque depende del precio
 *   de un viaje que todavía no existe; el despacho sí lo mira.
 */

/** Cuánto se guarda la lectura de un cuadro. */
export const MS_CUADRO_CERCA = 20_000;
/** El cuadro de la memoria: 0,01 grados, cerca de un kilómetro. */
const LADO_MEMORIA = 0.01;
/** Lo que se suma al recuadro para cubrir a cualquiera que esté dentro del cuadro, en km. */
const MARGEN_MEMORIA_KM = 0.8;
/** Tope de filas de una lectura (los más cercanos al centro del cuadro). */
const FILAS_MAXIMAS = 300;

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
type Cuadro = { libres: Libre[]; abiertos: string[] };

/** La lectura de los libres de un recuadro: exportada para que la prueba mire su plan. */
export const SQL_LIBRES_CERCA = `
  SELECT e.conductor_id AS id, e.servicio_id AS servicio, e.lat, e.lng
    FROM conductores_elegibles e
   WHERE e.servicio_id IN ('moto', 'carro') AND e.zona_id = ? AND e.lat IS NOT NULL
     AND ${sqlUbicacionSirve('e', 'e.conductor_id')}
     AND e.lat BETWEEN ? AND ? AND e.lng BETWEEN ? AND ?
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
 * Quien mira: si es cuenta de prueba (el despacho le ofrece conductores de prueba) y si además ve los
 * servicios abiertos solo para pruebas (las cuentas de revisión de las tiendas no, C-CUENTA-PRUEBA).
 * Se recuerda un minuto: es una lectura por su llave.
 */
async function cuentaQueMira(db: D1Database, usuarioId: string | null) {
  if (!usuarioId) return { dePrueba: false, veDePrueba: false };
  return recordarPorBase(db, `cerca-cuenta|${usuarioId}`, async () => {
    const f = await db
      .prepare(
        `SELECT u.es_prueba, EXISTS (SELECT 1 FROM revisores rv WHERE lower(rv.correo) = lower(u.correo)) AS revisor
           FROM usuarios u WHERE u.id = ?`,
      )
      .bind(usuarioId)
      .first<{ es_prueba: number | null; revisor: number }>();
    const dePrueba = Number(f?.es_prueba) === 1;
    return { dePrueba, veDePrueba: dePrueba && Number(f?.revisor) !== 1 };
  });
}

async function leerCuadro(
  db: D1Database,
  p: {
    zonaId: string;
    centro: { lat: number; lng: number };
    km: number;
    dePrueba: boolean;
    veDePrueba: boolean;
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
        p.dePrueba ? 1 : 0,
        p.centro.lat,
        p.centro.lat,
        p.centro.lng,
        p.centro.lng,
      ),
    db.prepare(SQL_ABIERTOS).bind(p.zonaId, p.veDePrueba ? 1 : 0),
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

function resumir(
  c: Cuadro,
  servicio: ServicioCerca,
  desde: { lat: number; lng: number },
  km: number,
  yo: string | null,
): CercaDeServicio {
  const abierto = c.abiertos.includes(servicio);
  const dentro = c.libres
    .filter((l) => abierto && l.servicio === servicio && l.id !== yo)
    .map((l) => ({ punto: l.punto, km: distanciaKm(l.punto, desde) }))
    .filter((l) => l.km <= km)
    .sort((a, b) => a.km - b.km);
  const vistos = new Map(dentro.map((l) => [`${l.punto.lat},${l.punto.lng}`, l.punto]));
  return {
    abierto,
    cuantos: dentro.length,
    minutos: dentro[0] ? minutosCerca(dentro[0].punto, desde) : null,
    // En orden de lugar, no de conductor ni de cercanía: la posición en la lista no dice quién es quién.
    puntos: [...vistos.values()]
      .slice(0, PUNTOS_MAXIMOS_CERCA)
      .sort((a, b) => a.lat - b.lat || a.lng - b.lng),
  };
}

/** Las motos y los carros libres alrededor de un punto de una ciudad. */
export async function cercaAntesDePedir(
  db: D1Database,
  p: {
    zona: { id: string; pais: string };
    lat: number;
    lng: number;
    /** Quien mira: si también conduce, no se cuenta a sí mismo (C-REPARTO-SIN-QUIEN-PIDE). */
    usuarioId?: string | null;
  },
): Promise<CercaRespuesta> {
  const ajustes = await leerAjustesCerca(db);
  if (!ajustes.encendido || ajustes.zonasApagadas.includes(p.zona.id)) return { activo: false };
  const cfg = await leerRadioOferta(db);
  // Sin destino no hay largo de viaje: el tope es el techo del servicio, como el «Avísame».
  const tope = (servicio: ServicioCerca) =>
    Math.min(
      KM_MAXIMO_OFERTA,
      radioDeLaOferta(cfg, { servicio, pais: p.zona.pais, kmViaje: null, minutosBuscando: 0 })
        .topeKm,
    );
  const kmMoto = tope('moto');
  const kmCarro = tope('carro');
  const celda = (n: number) => Math.floor(n / LADO_MEMORIA);
  const centro = {
    lat: (celda(p.lat) + 0.5) * LADO_MEMORIA,
    lng: (celda(p.lng) + 0.5) * LADO_MEMORIA,
  };
  const { dePrueba, veDePrueba } = await cuentaQueMira(db, p.usuarioId ?? null);
  const km = Math.max(kmMoto, kmCarro) + MARGEN_MEMORIA_KM;
  const cuadro = await recordarPorBase(
    db,
    `cerca|${p.zona.id}|${celda(p.lat)}|${celda(p.lng)}|${dePrueba ? 1 : 0}${veDePrueba ? 1 : 0}`,
    () => leerCuadro(db, { zonaId: p.zona.id, centro, km, dePrueba, veDePrueba }),
    Date.now(),
    MS_CUADRO_CERCA,
  );
  const yo = p.usuarioId ?? null;
  const r: Cerca = {
    moto: resumir(cuadro, 'moto', p, kmMoto, yo),
    carro: resumir(cuadro, 'carro', p, kmCarro, yo),
  };
  return { activo: true, ...r };
}
