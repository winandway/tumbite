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
 *
 * C-COMIDA-CON-CARTA (25 dic 2026, Richard) — todos los países. «Aprobado» no basta: en El Vigía había
 * un restaurante aprobado sin un solo plato, Driver ofrecía Comida, los conductores se conectaban y
 * nunca salía un pedido. Un comercio cuenta solo si ya tiene algo que vender (`sqlTieneQueVender`).
 */
/**
 * C-COMIDA-CON-CARTA: el comercio ya cargó algo que vender: un plato de su carta sin borrar (el
 * «agotado por hoy» cuenta: la carta existe) o un producto con precio en su tienda. Las dos lecturas
 * van por índice (`platos_restaurante` y la clave de `catalogo_ofertas`). Es la ÚNICA definición: la
 * usan Driver, la lista de servicios del cliente y el listado de restaurantes.
 */
export const sqlTieneQueVender = (r = 'r') =>
  `(EXISTS (SELECT 1 FROM platos pv WHERE pv.restaurante_id = ${r}.id AND pv.eliminado = 0)
    OR EXISTS (SELECT 1 FROM catalogo_ofertas ov WHERE ov.comercio_id = ${r}.id))`;

/** ¿Hay en esa zona (columna o parámetro SQL) un comercio aprobado que ya tenga algo que vender? */
export const sqlHayCartaEnZona = (zonaSql: string) =>
  `EXISTS (SELECT 1 FROM restaurantes r_cz WHERE r_cz.zona_id = ${zonaSql} AND r_cz.estado = 'aprobado'
            AND ${sqlTieneQueVender('r_cz')})`;

export const MENSAJE_SIN_RESTAURANTES =
  'Todavía no hay restaurantes en tu zona. Te avisamos cuando abra el primero.';

/** ¿Hay en la zona del conductor algún comercio aprobado que ya tenga algo que vender? */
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
          WHERE r.zona_id = d.zona_id AND r.estado = 'aprobado' AND ${sqlTieneQueVender('r')} LIMIT 1`,
          )
          .bind(conductorId)
          .first(),
      ),
    undefined,
    (hay) => hay,
  );
}

/**
 * El PRIMER comercio aprobado de una zona que ya tiene algo que vender: a los conductores de esa zona
 * les llega un aviso (solo si es el único que vende). Tope de 500 avisos. C-COMIDA-CON-CARTA: se
 * llama al aprobar y al cargar un plato; un comercio aprobado con la carta vacía no avisa nada.
 */
export async function avisarComidaAbierta(env: Env, db: D1Database, zonaId: string) {
  try {
    const { results: venden } = await db
      .prepare(
        `SELECT r.id FROM restaurantes r WHERE r.zona_id = ? AND r.estado = 'aprobado'
            AND ${sqlTieneQueVender('r')} LIMIT 2`,
      )
      .bind(zonaId)
      .all<{ id: string }>();
    if (venden.length !== 1) return 0;
    // Una sola vez por zona y por comercio que abre la Comida: guardar otro plato no repite el aviso.
    const marca = await db
      .prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
      .bind(`comida_abierta_avisada:${zonaId}`, String(venden[0]?.id))
      .run();
    if (!Number(marca.meta?.changes ?? 0)) return 0;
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
 * C-COMIDA-CON-CARTA: el comercio acaba de cargar algo que vender. Si ya está aprobado y con eso es
 * el primero de su zona que vende, Comida aparece en Driver y se avisa a los conductores.
 */
export async function avisarSiAbreComida(env: Env, db: D1Database, comercioId: string) {
  const f = await db
    .prepare("SELECT zona_id FROM restaurantes WHERE id = ? AND estado = 'aprobado'")
    .bind(comercioId)
    .first<{ zona_id: string }>()
    .catch(() => null);
  return f ? avisarComidaAbierta(env, db, String(f.zona_id)) : 0;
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

/** ¿Hay en la zona algún comercio aprobado de ese servicio que ya tenga algo que vender? */
export async function hayComerciosEnZona(db: D1Database, zonaId: string, servicioId: string) {
  const tipos = COMERCIOS_DE_SERVICIO.get(servicioId);
  if (!tipos) return true;
  return Boolean(
    await db
      .prepare(
        `SELECT 1 FROM restaurantes r WHERE r.zona_id = ? AND r.estado = 'aprobado'
            AND r.tipo_comercio IN (${tipos.map(() => '?').join(', ')})
            AND ${sqlTieneQueVender('r')} LIMIT 1`,
      )
      .bind(zonaId, ...tipos)
      .first(),
  );
}
