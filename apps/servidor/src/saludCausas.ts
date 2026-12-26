/**
 * C-SEMAFORO-DICE-LA-CAUSA (26 dic 2026, Gerencia: «que un dato de pruebas no vuelva a frenar una
 * publicación sin decir cuál fue») — todos los países. Por qué está en rojo cada pieza de dinero y
 * operación de /datos/salud: qué cuenta falló, cuántas son y hasta tres ejemplos para encontrarlas.
 *
 * - Solo se busca cuando la pieza YA dio «error» (C-LECTURAS-SALUD: en verde, ninguna consulta).
 * - C-SALUD-CAUSA-CON-SECRETO: son datos internos. /datos/salud es pública y solo llama aquí si la
 *   petición trae el secreto del reloj.
 * - Aun así sale en el registro de la publicación: ids de viaje, pedido o deuda, horas, zonas, servicios y monedas. Nunca un
 *   nombre, un teléfono, un correo, un monto ni el id de una persona.
 * - Solo lee, y no decide: la pieza dice ok o error; esto solo cuenta por qué.
 */
import { ciudadesSinComision } from './saludComisionComercios';
import { diasSinCuadrar } from './conciliacion';
import { DISPARADORES_AGENTE } from './esquemaAgentes';
import { DISPARADOR_TRANSICIONES } from './esquemaPedidos';
import { DISPARADORES_RETIRO_PAGO_MOVIL } from './esquemaRetirosPagoMovil';
import { SQL_PAGOS_COMIDA_ATASCADOS } from './internacional/pagoComida';
import { leerCorteReservas } from './finanzas/conductor';
import { DISPARADORES_BLOQUE_FLEX, DISPARADORES_EXCLUSIVIDAD } from './operaciones';
import { DIAS_REVISION_OLVIDADA } from './regalosDivoox';
import { MINUTOS_SALUD_RESERVAS, SQL_RESERVAS_SIN_ARREGLAR } from './reservasColgadas';
import { DISPARADORES_RETIROS } from './retiros';
import {
  DISPARADORES_SERVICIOS,
  SERVICIOS_CON_TARIFA,
  SQL_ENCENDIDOS_SIN_TARIFA,
} from './rutas/servicios';
import {
  SQL_DEUDAS_SIN_FECHA,
  SQL_TARIFAS_SIN_COMISION,
  SQL_VIAJES_COLGADOS,
} from './saludViajesSql';

/** Cuántos ejemplos da cada cuenta. */
export const EJEMPLOS_CAUSA = 3;

type Cuenta = { cuantas: number; ejemplos?: unknown[] };
type Causa = Record<string, unknown>;

/** Cuenta una lista (una sola consulta) y trae sus primeros ejemplos. Sin filas, nada que decir. */
async function cuenta(
  db: D1Database,
  lista: string,
  valores: unknown[] = [],
): Promise<Cuenta | undefined> {
  const { results } = await db
    .prepare(
      `SELECT /* causa de la salud */ *, COUNT(*) OVER () AS cuantas FROM (${lista}) LIMIT ${EJEMPLOS_CAUSA}`,
    )
    .bind(...valores)
    .all<Record<string, unknown> & { cuantas: number }>();
  const primera = results[0];
  if (!primera) return undefined;
  return {
    cuantas: Number(primera.cuantas),
    // Lo vacío no se dice (una reserva es de un viaje o de un pedido, no de los dos).
    ejemplos: results.map((fila) =>
      Object.fromEntries(Object.entries(fila).filter(([k, v]) => k !== 'cuantas' && v !== null)),
    ),
  };
}

const deLista = (todas: unknown[]): Cuenta | undefined =>
  todas.length ? { cuantas: todas.length, ejemplos: todas.slice(0, EJEMPLOS_CAUSA) } : undefined;

/** Los disparadores que sostienen cada pieza: si falta uno, la pieza está en rojo por eso. */
const DISPARADORES: Readonly<Record<string, readonly string[]>> = {
  retiros: DISPARADORES_RETIROS,
  servicios: DISPARADORES_SERVICIOS,
  exclusividad: [...DISPARADORES_EXCLUSIVIDAD, ...DISPARADORES_BLOQUE_FLEX],
  transiciones: [DISPARADOR_TRANSICIONES],
  agentes: DISPARADORES_AGENTE,
  retirosPagoMovil: DISPARADORES_RETIRO_PAGO_MOVIL,
};

const CAUSAS: Readonly<Record<string, (db: D1Database) => Promise<Causa>>> = {
  viajes: async (db) => ({
    reservasColgadas: await cuenta(db, SQL_VIAJES_COLGADOS),
    deudasCobradasSinFecha: await cuenta(db, SQL_DEUDAS_SIN_FECHA),
    tarifasSinComision: await cuenta(db, SQL_TARIFAS_SIN_COMISION),
  }),

  reservasColgadas: async (db) => ({
    sinArreglar: await cuenta(db, SQL_RESERVAS_SIN_ARREGLAR, [
      await leerCorteReservas(db),
      `-${MINUTOS_SALUD_RESERVAS} minutes`,
    ]),
  }),

  retiros: async (db) => {
    const f = await db
      .prepare(
        "SELECT /* causa de la salud */ valor FROM config WHERE clave = 'retiros_conciliacion'",
      )
      .first<{ valor: string }>();
    const c = f ? (JSON.parse(f.valor) as { cuadra?: boolean; cuando?: string }) : null;
    return {
      conciliacionSinCuadrar: c?.cuadra === false ? { desde: c.cuando ?? null } : undefined,
    };
  },

  // Las mismas dos condiciones de `saludCobros` (liquidaciones.ts, de la billetera congelada: no se
  // toca). La prueba de las causas falla si una cambia y la otra no.
  cobros: async (db) => ({
    enRevision: await cuenta(
      db,
      `SELECT pedido_id AS pedido, estado, creado_en AS desde
         FROM liquidaciones WHERE estado = 'revision' ORDER BY creado_en`,
    ),
    atrasados: await cuenta(
      db,
      `SELECT pedido_id AS pedido, estado, creado_en AS desde
         FROM liquidaciones WHERE estado IN ('pendiente', 'capturando', 'reintentar')
          AND creado_en < datetime('now', '-2 hours') ORDER BY creado_en`,
    ),
  }),

  dinero: async (db) => ({
    diasSinCuadrar: deLista(
      (await diasSinCuadrar(db)).filter((d) => !d.excusado).map((d) => d.dia),
    ),
  }),

  pagoComida: async (db) => ({
    porPagarVencidos: await cuenta(db, SQL_PAGOS_COMIDA_ATASCADOS.porPagarVencidos),
    reportadosSinRespuesta: await cuenta(db, SQL_PAGOS_COMIDA_ATASCADOS.reportadosSinRespuesta),
    esperandoConductor: await cuenta(db, SQL_PAGOS_COMIDA_ATASCADOS.esperandoConductor),
  }),

  // Las mismas condiciones de `saludRegalos` (regalosDivoox.ts, que no se toca: es de la billetera
  // congelada). Si una cambia allá, cambia aquí. El código del cupón no se dice: el de un referido
  // puede llevar el nombre de una persona.
  regalos: async (db) => ({
    cuponesPasados: soloCuantas(
      await cuenta(
        db,
        `SELECT 1 AS n FROM cupones_divoox c WHERE (SELECT COALESCE(SUM(u.monto), 0)
           FROM usos_cupon_divoox u WHERE u.codigo = c.codigo AND u.estado <> 'liberado') > c.presupuesto`,
      ),
    ),
    cobradosSinCredito: await cuenta(
      db,
      `SELECT u.operacion_id AS operacion, u.cerrado_en AS desde FROM usos_cupon_divoox u
        WHERE u.estado = 'cobrado' AND u.cerrado_en > datetime('now', '-7 days')
          AND NOT EXISTS (SELECT 1 FROM movimientos m
                           WHERE m.usuario_id = u.conductor_id AND m.referencia = 'regalo-divoox:' || u.id)`,
    ),
    apartadosSinCerrar: await cuenta(
      db,
      `SELECT u.operacion_id AS operacion, COALESCE(o.actualizado_en, p.cancelado_en, p.creado_en) AS desde
         FROM usos_cupon_divoox u
         LEFT JOIN operaciones o ON o.id = u.operacion_id LEFT JOIN pedidos p ON p.id = u.operacion_id
        WHERE u.estado = 'apartado'
          AND NOT EXISTS (SELECT 1 FROM regalos_en_revision rv WHERE rv.uso_id = u.id AND rv.estado = 'pendiente')
          AND ((o.estado_general IN ('terminada', 'cancelada', 'sin_conductor') AND o.actualizado_en < datetime('now', '-1 hour'))
            OR (p.estado = 'cancelado' AND COALESCE(p.cancelado_en, p.creado_en) < datetime('now', '-1 hour')))`,
    ),
    revisionesOlvidadas: await cuenta(
      db,
      `SELECT operacion_id AS operacion, creado_en AS desde FROM regalos_en_revision
        WHERE estado = 'pendiente' AND creado_en < datetime('now', '-${DIAS_REVISION_OLVIDADA} days')`,
    ),
  }),

  // La referencia de una ocupación es el id del CONDUCTOR: de esas solo se dice cuántas y de qué clase.
  exclusividad: async (db) => ({
    viajesSinCuadrar: await cuenta(
      db,
      'SELECT problema, referencia AS operacion FROM inconsistencias_operaciones_viajes',
    ),
    ocupacionesSinCuadrar: await cuenta(
      db,
      'SELECT problema, COUNT(*) AS conductores FROM inconsistencias_operaciones_ocupacion GROUP BY problema',
    ),
    conectadosEnBloqueFlex: soloCuantas(
      await cuenta(
        db,
        `SELECT 1 AS n FROM conductor_ocupacion c JOIN repartidores d ON d.usuario_id = c.conductor_id
          WHERE c.ruta_id IS NOT NULL AND d.conectado = 1`,
      ),
    ),
  }),

  tarifas: async (db) => ({
    encendidosSinTarifa: await cuenta(db, SQL_ENCENDIDOS_SIN_TARIFA, [
      JSON.stringify([...SERVICIOS_CON_TARIFA]),
    ]),
  }),

  disputas: async (db) => ({
    porResponder: await cuenta(
      db,
      `SELECT vence_en AS vence FROM disputas WHERE estado IN ('needs_response', 'warning_needs_response')
          AND (vence_en IS NULL OR vence_en < datetime('now', '+2 days')) ORDER BY vence_en`,
    ),
  }),

  comisionComercios: async (db) => ({
    ciudadesSinComision: deLista(await ciudadesSinComision(db)),
  }),
};

function soloCuantas(c: Cuenta | undefined): Cuenta | undefined {
  return c && { cuantas: c.cuantas };
}

/** La pieza está en rojo y ninguna de sus cuentas lo explica: la consulta falló o ya se arregló. */
export const SIN_EXPLICACION =
  'Al volver a mirar no había nada: se arregló en ese momento o la consulta de la pieza falló (está en el registro del servidor).';

/**
 * El detalle de cada pieza en «error». `otras` suma las causas que necesitan algo de quien llama (la
 * lista de tareas del reloj). Una causa que falla no tumba la salud ni tapa a las demás.
 */
export async function causasDeSalud(
  db: D1Database,
  piezas: Readonly<Record<string, string>>,
  presentes?: ReadonlySet<string>,
  otras: Readonly<Record<string, (db: D1Database) => Promise<Causa>>> = {},
): Promise<Record<string, Causa>> {
  const causas = new Map(Object.entries({ ...CAUSAS, ...otras }));
  const disparadores = new Map(Object.entries(DISPARADORES));
  const salida: [string, Causa][] = [];
  for (const [pieza, estado] of Object.entries(piezas)) {
    if (estado !== 'error') continue;
    const faltan = presentes
      ? (disparadores.get(pieza) ?? []).filter((nombre) => !presentes.has(nombre))
      : [];
    const buscar = causas.get(pieza);
    if (!buscar && !faltan.length) continue;
    // Una detrás de otra: si la base está mal, falla UNA consulta y no diez a la vez.
    const hallado = buscar
      ? await buscar(db).catch((e: unknown) => {
          console.error('salud: causa de', pieza, e);
          return {} as Causa;
        })
      : {};
    const causa = Object.fromEntries(
      Object.entries({
        disparadoresQueFaltan: faltan.length ? faltan : undefined,
        ...hallado,
      }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)),
    );
    salida.push([pieza, Object.keys(causa).length ? causa : { nota: SIN_EXPLICACION }]);
  }
  return Object.fromEntries(salida);
}
