import {
  SERVICIOS_TIENDA,
  TEXTOS_TIPO_COMERCIO_CERRADO,
  servicioDeComercio,
  tiposComercioAbiertos,
} from '@tumbite/compartido';
import type { Ctx } from './sesion';
import { entornoDe } from './entorno';
import { SERVICIOS_PILOTO, serviciosImplementados } from './esquema';
import { ErrorDatos } from './validar';

/**
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026, rechazo 5.6 de Apple a Divoox Merchant) — todos los países.
 * El interruptor de los servicios de tienda (Mercado, Farmacia, Licores, Agua y «Más») es UNO: el
 * mismo que decide si la vitrina de tiendas responde (`exigirServicio` en `rutas/tiendas.ts`).
 *
 * - Construido en este sitio: en el de pruebas, los de `SERVICIOS_EN_PRUEBA`; en producción solo
 *   lo que está en `SERVICIOS_IMPLEMENTADOS` (hoy ninguna tienda).
 * - En la computadora (recorrido local), con `TIENDAS_LOCAL=1`.
 * - Encendido «solo piloto» en alguna ciudad (`servicios_piloto`).
 *
 * Sin eso, el servicio está apagado en todas partes y un negocio de ese tipo no se puede registrar:
 * se le dice por qué, en la app y en el servidor, con la misma regla.
 */
export function tiendaConstruidaAqui(c: Ctx, servicio: string): boolean {
  const entorno = entornoDe(c.req.url);
  if (entorno === 'local' && c.env.TIENDAS_LOCAL === '1') return true;
  return serviciosImplementados(entorno).has(servicio);
}

/** Los servicios de tienda encendidos en alguna parte (construidos aquí o en piloto). Una lectura. */
export async function serviciosDeTiendaEncendidos(c: Ctx, db: D1Database): Promise<Set<string>> {
  const encendidos = new Set<string>(SERVICIOS_TIENDA.filter((s) => tiendaConstruidaAqui(c, s)));
  const enPiloto = SERVICIOS_TIENDA.filter((s) => !encendidos.has(s) && SERVICIOS_PILOTO.has(s));
  if (enPiloto.length) {
    const { results } = await db
      .prepare(
        `SELECT DISTINCT servicio_id AS s FROM servicios_piloto
          WHERE servicio_id IN (${enPiloto.map(() => '?').join(', ')})`,
      )
      .bind(...enPiloto)
      .all<{ s: string }>();
    for (const r of results) encendidos.add(r.s);
  }
  return encendidos;
}

/** Los tipos de comercio que se pueden registrar hoy (restaurante siempre). */
export async function tiposComercioQueSeRegistran(c: Ctx, db: D1Database) {
  return tiposComercioAbiertos(await serviciosDeTiendaEncendidos(c, db));
}

/**
 * Frena el alta (o el cambio de tipo) de un negocio cuyo servicio está apagado en todas partes, con
 * un mensaje claro (409, código `tipo_comercio_cerrado`). Un negocio que YA es de ese tipo sigue
 * editando sus datos: nada de lo que existe se rompe.
 */
export async function exigirTipoComercioAbierto(
  c: Ctx,
  db: D1Database,
  tipo: string | null | undefined,
  tipoActual: string | null = null,
): Promise<void> {
  if (!tipo || tipo === 'restaurante' || tipo === tipoActual) return;
  const encendidos = await serviciosDeTiendaEncendidos(c, db);
  if (encendidos.has(servicioDeComercio(tipo))) return;
  // En español aquí; `mensajesEn.ts` lo pasa al inglés según la petición (C-INGLES-PRINCIPAL).
  throw new ErrorDatos(
    TEXTOS_TIPO_COMERCIO_CERRADO.es.error,
    'tipoComercio',
    409,
    'tipo_comercio_cerrado',
  );
}
