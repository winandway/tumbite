import { CARROCERIAS, carroceriaHaceCarga } from '@tumbite/compartido';
import { baseReal } from './agrupador';
import type { Env } from './env';
import { sqlAptos } from './aprobadosNoElegibles';
import { recordar } from './memoriaCorta';
import { notificar } from './notificaciones';

/**
 * C-SERVICIO-SIN-OFERTA (23 nov 2026, Richard) — todos los países. En cada ciudad se arranca por motos,
 * después restaurantes (cuando ya hay transporte) y al final los clientes. Comida aparece sola en
 * Driver cuando la zona tiene al menos un restaurante aprobado; antes no se ofrece ni deja conectarse
 * (un conductor quedó «conectado a Comida» esperando pedidos en un pueblo sin restaurantes).
 */
export const MENSAJE_SIN_RESTAURANTES =
  'Todavía no hay restaurantes en tu zona. Te avisamos cuando abra el primero.';

/** ¿Hay algún restaurante aprobado en la zona del conductor? (una lectura por índice). */
export async function hayRestaurantesDelConductor(db: D1Database, conductorId: string) {
  // C-DRIVER-LIVIANO: el «sí» sale de la memoria corta; el «no» se lee siempre, para que el primer
  // restaurante aprobado de la zona deje conectarse a Comida en el acto (nunca un minuto después).
  return recordar(
    `hay_restaurantes:${conductorId}`,
    async () =>
      Boolean(
        await db
          .prepare(
            `SELECT 1 FROM restaurantes r JOIN repartidores d ON d.usuario_id = ?
          WHERE r.zona_id = d.zona_id AND r.estado = 'aprobado' LIMIT 1`,
          )
          .bind(conductorId)
          .first(),
      ),
    undefined,
    (hay) => hay,
  );
}

/**
 * El PRIMER restaurante aprobado de una zona: a los conductores de esa zona les llega un aviso (una
 * sola vez en la vida de la zona: solo si este es el único aprobado). Tope de 500 avisos.
 */
export async function avisarComidaAbierta(env: Env, db: D1Database, zonaId: string) {
  try {
    const n = await db
      .prepare("SELECT COUNT(*) AS n FROM restaurantes WHERE zona_id = ? AND estado = 'aprobado'")
      .bind(zonaId)
      .first<{ n: number }>();
    if (Number(n?.n) !== 1) return 0;
    const { results } = await db
      .prepare(
        `SELECT d.usuario_id AS id FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
          WHERE d.zona_id = ? AND u.activo = 1 AND u.rol = 'repartidor' LIMIT 500`,
      )
      .bind(zonaId)
      .all<{ id: string }>();
    for (const r of results)
      await notificar(env, db, { id: r.id, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? 'Food is open in your area' : 'Ya hay Comida en tu zona',
        cuerpo:
          i === 'en'
            ? 'The first restaurant in your area is open. You can now turn on Food in Divoox Driver.'
            : 'Abrió el primer restaurante de tu zona. Ya puedes encender Comida en Divoox Driver.',
        datos: { tipo: 'comida_abierta' },
      })).catch((e: unknown) => console.error('comida abierta: aviso', String(e)));
    return results.length;
  } catch (e) {
    console.error('comida abierta', String(e));
    return 0;
  }
}

/**
 * C-SERVICIO-SIN-OFERTA, lado del cliente (23 nov 2026, Tucaní) — todos los países. Los servicios
 * que el cliente solo puede pedir si en la zona hay quien los tome: Envíos estaba abierto y con tarifa
 * en Tucaní, nadie lo tomaba y la app de clientes lo ofrecía igual (el pedido quedaba «buscando»).
 */
export const SERVICIOS_CON_CONDUCTOR = new Set([
  'envios',
  'carga',
  'motocarga',
  'motocarro',
  // C-AMBULANCIA (17 dic 2026): se ofrece solo donde hay una ambulancia aprobada y disponible.
  'ambulancia',
]);

/** C-AMBULANCIA: ¿hay en la zona una ambulancia aprobada, disponible y con celular? */
export const SQL_HAY_AMBULANCIA = `SELECT 1 FROM ambulancias a JOIN vehiculos v ON v.id = a.vehiculo_id
   WHERE a.zona_id = ? AND a.disponible = 1 AND a.telefono != '' AND v.estado = 'aprobado'
     AND v.carroceria = 'ambulancia' LIMIT 1`;

/**
 * ¿Hay en la zona al menos un conductor que el reparto tomaría para ese servicio con solo abrir
 * Driver? Es la MISMA vista `conductores_elegibles` sin «conectado» (`sqlAptos`), nunca una regla
 * aparte. Solo lee: los conductores de esa zona por su índice, una consulta.
 *
 * C-CARGA-PILOTO (11 dic 2026): en Carga además hace falta pick-up, van o camión. La vista solo mira
 * el tipo («carro»), así que un auto contaba como «hay quien lo tome» y el flete quedaba buscando.
 */
/**
 * C-QUIEN-LO-TOME-CACHE (14 dic 2026, orden de Gerencia) — todos los países. El inicio de la app de
 * clientes (y los banners y la web) preguntaba esto en CADA carga: unas 190 consultas por minuto y
 * el 85 % de todas las filas leídas de producción (5,5 millones cada media hora). La respuesta se
 * recuerda 60 s por zona y servicio en el aislado (como los banners): lo que ve el cliente es el
 * mismo, con hasta un minuto de retraso cuando un conductor se aprueba o deja de estar apto.
 */
export const CACHE_QUIEN_LO_TOME_MS = 60_000;
// El VALOR ya resuelto, nunca la promesa (C-SIN-PROMESA-COMPARTIDA: una promesa de otra petición
// no se puede esperar en Workers).
const recordados = new WeakMap<object, Map<string, { hasta: number; si: boolean }>>();

export async function hayQuienLoTome(
  db: D1Database,
  zonaId: string,
  servicioId: string,
  ahora: number = Date.now(),
): Promise<boolean> {
  let deLaBase = recordados.get(baseReal(db));
  if (!deLaBase) {
    deLaBase = new Map();
    recordados.set(baseReal(db), deLaBase);
  }
  const clave = `${zonaId}|${servicioId}`;
  const g = deLaBase.get(clave);
  if (g && g.hasta > ahora) return g.si;
  // Un error no se recuerda: sale de aquí y la próxima carga vuelve a preguntar.
  const si = await consultarQuienLoTome(db, zonaId, servicioId);
  if (deLaBase.size > 2_000) deLaBase.clear();
  deLaBase.set(clave, { hasta: ahora + CACHE_QUIEN_LO_TOME_MS, si });
  return si;
}

/** Olvida lo recordado (al aprobar o apagar a alguien, o en las pruebas). */
export function olvidarQuienLoTome(db: D1Database) {
  recordados.delete(baseReal(db));
}

async function consultarQuienLoTome(db: D1Database, zonaId: string, servicioId: string) {
  if (servicioId === 'ambulancia')
    return Boolean(await db.prepare(SQL_HAY_AMBULANCIA).bind(zonaId).first());
  const aptos = sqlAptos(undefined, 'dz');
  // C-MOTOCARGA: en Motocarga hace falta una motocarga o un motocarro (la vista solo mira el tipo
  // «moto»). C-MOTOCARRO: en Motocarro, un motocarro.
  const deCarga =
    servicioId === 'carga'
      ? CARROCERIAS.filter(carroceriaHaceCarga)
      : servicioId === 'motocarga'
        ? ['motocarga', 'motocarro']
        : servicioId === 'motocarro'
          ? ['motocarro']
          : [];
  return Boolean(
    await db
      .prepare(
        `WITH dz AS (SELECT usuario_id AS id FROM repartidores WHERE zona_id = ?)
         SELECT 1 FROM (${aptos}) a WHERE a.servicio_id = ?${
           deCarga.length
             ? ` AND EXISTS (SELECT 1 FROM vehiculos h WHERE h.id = a.vehiculo_id
                   AND h.carroceria IN (${deCarga.map(() => '?').join(', ')}))`
             : ''
         } LIMIT 1`,
      )
      .bind(zonaId, servicioId, ...deCarga)
      .first(),
  );
}

/**
 * C-SERVICIO-SIN-OFERTA, Comida y tiendas al cliente (24 nov 2026, ensayo general en Tucaní) — todos
 * los países. Comida en una zona sin restaurantes llevaba a «No restaurants in your area yet. Coming
 * soon!». Cada servicio de comercios se ofrece solo donde hay al menos uno aprobado de su tipo (el
 * mismo `tipo_comercio` que usa el catálogo).
 */
export const COMERCIOS_DE_SERVICIO: ReadonlyMap<string, readonly string[]> = new Map([
  ['comida', ['restaurante']],
  ['mercado', ['mercado', 'conveniencia']],
  ['farmacia', ['farmacia']],
  ['licores', ['licores']],
  // C-AGUA-RECARGA: Agua en botellón, solo donde hay una recargadora o distribuidora aprobada.
  ['agua', ['agua']],
]);

/** ¿Hay en la zona algún comercio aprobado de ese servicio? Una lectura por el índice de la zona. */
export async function hayComerciosEnZona(db: D1Database, zonaId: string, servicioId: string) {
  const tipos = COMERCIOS_DE_SERVICIO.get(servicioId);
  if (!tipos) return true;
  return Boolean(
    await db
      .prepare(
        `SELECT 1 FROM restaurantes WHERE zona_id = ? AND estado = 'aprobado'
            AND tipo_comercio IN (${tipos.map(() => '?').join(', ')}) LIMIT 1`,
      )
      .bind(zonaId, ...tipos)
      .first(),
  );
}
