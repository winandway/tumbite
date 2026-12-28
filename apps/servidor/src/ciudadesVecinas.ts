import { esZonaDePrueba } from './territorio';
import { ErrorDatos } from './validar';

/**
 * C-CIUDADES-VECINAS (27 dic 2026, Richard por Gerencia) — todos los países, apagado de fábrica.
 * Dos ciudades vecinas y abiertas pueden compartir el reparto de Moto y Carro, en los dos sentidos: el
 * viaje le llega a quien está cerca, sea de la ciudad que sea. Cada conductor conserva su ciudad.
 *
 * - Interruptor por PAREJA de ciudades. Cada pareja encendida son dos filas de `config`, una por sentido
 *   (`reparto_vecinas:<ciudad del viaje>:<ciudad vecina>` = '1'): la consulta las halla por la llave, sin
 *   recorrer nada, y vale en la siguiente vuelta sin publicar.
 * - Solo amplía DE QUÉ CIUDADES salen los conductores de un viaje. No toca el radio, el orden (cercanía),
 *   la tarifa, la comisión, los regalos ni el equipo del Gerente.
 * - El servicio tiene que estar abierto en las DOS ciudades: si una lo cierra, dejan de compartirlo.
 */
export const PREFIJO_VECINAS = 'reparto_vecinas:';
export const SERVICIOS_ENTRE_VECINAS = ['moto', 'carro'] as const;
const EN_SERVICIOS = SERVICIOS_ENTRE_VECINAS.map((s) => `'${s}'`).join(', ');

const VECINA = `substr(k.clave, instr(substr(k.clave, ${PREFIJO_VECINAS.length + 1}), ':') + ${PREFIJO_VECINAS.length + 1})`;

/** Las ciudades vecinas (encendidas) de `zona`, sin ella misma. Usa `zona` dos veces. */
const sqlVecinas = (zona: string) =>
  `SELECT ${VECINA}
     FROM config k
    WHERE k.clave >= '${PREFIJO_VECINAS}' || ${zona} || ':' AND k.clave < '${PREFIJO_VECINAS}' || ${zona} || ';'
      AND k.valor = '1'`;

/**
 * Las que además comparten ESE servicio: es Moto o Carro y está abierto hoy en las DOS ciudades, con las
 * mismas condiciones de `conductores_elegibles`. La vista ya mira la ciudad del conductor; aquí se mira
 * también la del viaje: si la cierran, el vecino deja de recibirlo, igual que los de esa ciudad.
 */
const sqlVecinasCon = (zona: string, servicio: string) =>
  `${sqlVecinas(zona)} AND ${servicio} IN (${EN_SERVICIOS})
      AND (SELECT COUNT(*) FROM servicios_zona sv
            WHERE sv.servicio_id = ${servicio} AND sv.zona_id IN (${zona}, ${VECINA}) AND sv.estado = 'disponible'
              AND (sv.activo_desde IS NULL OR sv.activo_desde <= datetime('now'))
              AND (sv.activo_hasta IS NULL OR sv.activo_hasta > datetime('now'))) = 2`;

/**
 * Las ciudades cuyos conductores reciben los viajes de `zona` para `servicio`: ella misma y, en Moto y
 * Carro, sus vecinas encendidas. Va dentro de un `IN`. La pareja vale en los dos sentidos, así que también
 * responde «de qué ciudades recibe viajes un conductor de `zona`».
 * Solo para consultas que ya entran por el conductor o por el viaje; para buscar conductores por ciudad,
 * `sqlElegiblesDelReparto`.
 */
export const sqlZonasDelReparto = (zona: string, servicio: string) =>
  `(SELECT ${zona} UNION ALL ${sqlVecinasCon(zona, servicio)})`;

/**
 * Los conductores elegibles de esas ciudades: va en el FROM, en vez de `conductores_elegibles e`. Entra
 * SIEMPRE por la ciudad (índice de `repartidores` por zona): con un `IN` en el WHERE la base prefería
 * recorrer a todos los conductores del país, aun con todo apagado (C-DESPACHO-LIVIANO). El CROSS JOIN
 * fija ese orden: no cambiarlo por JOIN. Si la consulta une más tablas por
 * el conductor, también con CROSS JOIN (la prueba «ninguna consulta recorre a todos…» lee cada plan).
 */
export const sqlElegiblesDelReparto = (zona: string, servicio: string) =>
  `(SELECT ${zona} AS zona UNION ALL ${sqlVecinasCon(zona, servicio)}) cz
         CROSS JOIN conductores_elegibles e ON e.zona_id = cz.zona`;

/**
 * La misma regla para las preguntas previas («¿hay algún viaje buscando que pueda recibir un conductor de
 * `zona`?»), donde el servicio es el de cada viaje (`o`): las ciudades van solas en el `IN`, para que la
 * consulta entre por el índice de los que buscan, y el servicio se mira después (C-DESPACHO-LIVIANO). Es
 * una condición necesaria: si el servicio está abierto lo decide la consulta que va detrás.
 */
export const sqlViajeEnSuReparto = (o: string, zona: string) =>
  `${o}.zona_id IN (SELECT ${zona} UNION ALL ${sqlVecinas(zona)})
     AND (${o}.zona_id = ${zona} OR ${o}.servicio_id IN (${EN_SERVICIOS}))`;

/**
 * ¿`a` y `b` tienen pareja guardada, encendida o apagada? Es la pregunta de los bonos por meta: al apagar
 * una pareja, los viajes que ya se hicieron entre ellas se siguen contando igual. Una lectura por la llave.
 */
export const sqlSonPareja = (a: string, b: string) =>
  `EXISTS (SELECT 1 FROM config k WHERE k.clave = '${PREFIJO_VECINAS}' || ${a} || ':' || ${b})`;

/** Las parejas guardadas de `zona`, encendidas o apagadas (columna `zona`). Sin ninguna no lee nada. */
export const sqlSusParejas = (zona: string) =>
  `(SELECT ${VECINA} AS zona FROM config k
     WHERE k.clave >= '${PREFIJO_VECINAS}' || ${zona} || ':' AND k.clave < '${PREFIJO_VECINAS}' || ${zona} || ';')`;

/** ¿`zona` tiene alguna pareja encendida? Una entrada por la llave: sin ninguna no lee nada. */
export const sqlTieneVecinas = (zona: string) => `EXISTS (${sqlVecinas(zona)})`;

/** Los valores de `sqlElegiblesDelReparto('?', '?')`, en su orden. */
export const valoresZonasDelReparto = (zona: string, servicio: string) =>
  [zona, zona, zona, servicio, servicio, zona] as const;

export type ParejaVecina = { a: string; b: string; encendido: boolean };

/** Las parejas guardadas, encendidas y apagadas, una vez cada una (a < b). */
export async function leerParejas(db: D1Database): Promise<ParejaVecina[]> {
  const { results } = await db
    .prepare('SELECT clave, valor FROM config WHERE clave >= ?1 AND clave < ?2 ORDER BY clave')
    .bind(PREFIJO_VECINAS, `${PREFIJO_VECINAS.slice(0, -1)};`)
    .all<{ clave: string; valor: string }>();
  return results
    .map((r) => {
      const [a = '', b = ''] = r.clave.slice(PREFIJO_VECINAS.length).split(':');
      return { a, b, encendido: r.valor === '1' };
    })
    .filter((p) => p.a && p.b && p.a < p.b);
}

/** Enciende o apaga una pareja, en los dos sentidos a la vez. */
export async function guardarPareja(db: D1Database, p: ParejaVecina): Promise<void> {
  if (p.a === p.b) throw new ErrorDatos('Elige dos ciudades distintas.', 'ciudades', 422);
  const { results } = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id IN (?1, ?2)')
    .bind(p.a, p.b)
    .all<{ id: string; nombre: string; pais: string }>();
  if (results.length !== 2) throw new ErrorDatos('Esa ciudad no existe.', 'ciudades', 404);
  if (results[0]!.pais !== results[1]!.pais)
    throw new ErrorDatos('Las dos ciudades tienen que ser del mismo país.', 'ciudades', 422);
  // C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: los viajes de prueba no le suenan a un conductor de verdad. Apagar sí.
  if (p.encendido && esZonaDePrueba(results[0]!.nombre) !== esZonaDePrueba(results[1]!.nombre))
    throw new ErrorDatos('Una ciudad de pruebas solo se une con otra de pruebas.', 'ciudades', 422);
  const guardar = (de: string, a: string) =>
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(`${PREFIJO_VECINAS}${de}:${a}`, p.encendido ? '1' : '0');
  await db.batch([guardar(p.a, p.b), guardar(p.b, p.a)]);
}
