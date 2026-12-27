import { auditorEncendido, cursorDe, faltanDesde } from './avance';
import { partirRazon } from './depende';
import { desgloses, tresNumeros } from './numeros';
import {
  aSql,
  DIA,
  enObservacion,
  ESTADOS,
  type Estado,
  type Evidencia,
  HORA,
  ms,
  MUESTRA_REVISADA,
  VERSION_REGLAS,
} from './reglas';

const leerEvidencia = (texto: string): Evidencia[] => {
  try {
    const x = JSON.parse(texto) as unknown;
    return Array.isArray(x) ? (x as Evidencia[]) : [];
  } catch {
    return [];
  }
};

/** Lo que ve el equipo en la pestaña del auditor. Mirar no escribe. */
export type Alcance = { sql: string; valores: unknown[] };
/** Los siete días que terminan en `hasta`: el número y su lista miran exactamente los mismos. */
const tramo = (hasta: string) => {
  const desde = aSql((ms(hasta) ?? 0) - 7 * DIA);
  return [desde, hasta, desde, hasta];
};
/**
 * De dónde salen el número y su lista: una sola pieza, para que cada número sea igual a las filas que
 * abre. Entra en la semana el asunto que empezó en ella o que cambió de estado en ella: así se ve el
 * viejo que se reabrió. Las cuentas de prueba quedan fuera; la que se fue a otro estado no (aquí queda
 * marcada como de prueba, pero lo que se midió aquí se midió).
 */
export const SIN_PRUEBA = "(COALESCE(u.es_prueba, 0) = 0 OR u.clave_hash = '!reflejo')";
const donde = (alcance: Alcance) =>
  `FROM auditor_asuntos a
     JOIN camila_personas p ON p.id = a.persona_id
     LEFT JOIN usuarios u ON u.id = p.usuario_id
    WHERE ((a.inicio_en >= ? AND a.inicio_en <= ?) OR (a.estado_en >= ? AND a.estado_en <= ?))
      AND ${SIN_PRUEBA}${alcance.sql}`;

/**
 * Desde cuándo hay historia de cada fuente en esta base: antes de esa hora no hay con qué comprobar. Nula si
 * todavía no hay. De los papeles cuenta desde que la bitácora anota cómo estaban antes.
 */
export async function historiaDe(
  db: D1Database,
): Promise<{ tema: string; desde: string | null }[]> {
  const primera = async (tema: string, sql: string) => ({
    tema,
    desde: (await db.prepare(sql).first<{ en: string | null }>())?.en ?? null,
  });
  return Promise.all([
    primera('conectarse', 'SELECT en FROM conexion_intentos ORDER BY en LIMIT 1'),
    primera(
      'documentos_aprobacion',
      `SELECT creado_en AS en FROM auditoria_admin
        WHERE accion IN ('conductor.documento', 'vehiculo.documento')
          AND json_extract(antes_json, '$.estado') IS NOT NULL ORDER BY id LIMIT 1`,
    ),
    primera('saldo_recarga', 'SELECT MIN(creado_en) AS en FROM recargas_pago_movil'),
  ]);
}

/** Sin una vuelta que avance en estas horas, con mensajes por leer, está detenido. */
const HORAS_DETENIDO = 3;

/**
 * Cada base contesta lo suyo y la entrada las junta (C-COLAS-DE-TODOS-LOS-ESTADOS): por eso la forma. Los
 * conteos van en `totales`, `faltan` y filas con `clave`, que se suman; cómo va cada base, en `bases`,
 * una fila por base.
 */
export async function resumenAuditor(db: D1Database, alcance: Alcance, ahora = Date.now()) {
  const hasta = aSql(ahora);
  const { results } = await db
    .prepare(
      `SELECT a.estado, a.razon, COUNT(*) AS n, SUM(a.comprobable) AS comprobables ${donde(alcance)}
        GROUP BY a.estado, a.razon`,
    )
    .bind(...tramo(hasta), ...alcance.valores)
    .all<{ estado: Estado; razon: string; n: number; comprobables: number }>();
  const suma = (campo: 'n' | 'comprobables') =>
    results.reduce((t, f) => t + Number(campo === 'n' ? f.n : f.comprobables), 0);
  const cursor = await cursorDe(db, ahora);
  const [encendido, faltan, ultima, historia] = await Promise.all([
    auditorEncendido(db),
    faltanDesde(db, cursor, ahora),
    db
      .prepare('SELECT en AS vuelta, ultimo_en AS leido FROM auditor_avance WHERE id = 1')
      .first<{ vuelta: string; leido: string }>(),
    historiaDe(db),
  ]);
  const viejo = aSql(ahora - HORAS_DETENIDO * HORA);
  return {
    encendido,
    reglas: VERSION_REGLAS,
    calculadoEn: hasta,
    totales: { asuntos: suma('n'), comprobables: suma('comprobables') },
    // Los tres van siempre juntos y suman el total; debajo, los siete.
    numeros: tresNumeros(results),
    // De dónde sale cada uno. Cada lista suma su número.
    ...desgloses(results),
    enObservacion: enObservacion(MUESTRA_REVISADA),
    estados: ESTADOS.map((clave) => ({
      clave,
      cuantos: results.filter((f) => f.estado === clave).reduce((t, f) => t + Number(f.n), 0),
    })),
    faltan: faltan.faltan,
    bases: [
      {
        leidoHasta: ultima?.leido ?? null,
        faltanDesde: faltan.desde,
        historia,
        detenido:
          encendido &&
          faltan.desde !== null &&
          faltan.desde < viejo &&
          (ultima?.vuelta ?? '') < viejo,
      },
    ],
  };
}

export const ASUNTOS_POR_PAGINA = 30;
type FilaLista = {
  id: string;
  persona_id: string;
  nombre: string;
  canal: string;
  tema: string;
  temas: string;
  estado: string;
  razon: string;
  evidencia: string;
  contesto: string;
  inicio_en: string;
  respuesta_en: string | null;
};

/**
 * Los asuntos de un estado, lo más nuevo arriba. `sigue`: el último que ya se mostró, en un solo texto,
 * porque la entrada guarda el de cada base.
 */
export async function asuntosDe(
  db: D1Database,
  alcance: Alcance,
  d: { hasta: string; estado: Estado; sigue?: string | null },
) {
  const [inicio, id] = (d.sigue ?? '').split('|');
  const desdeAqui = inicio && id ? [inicio, id] : [];
  const { results } = await db
    .prepare(
      `SELECT a.id, a.persona_id, p.nombre, a.canal, a.tema, a.temas, a.estado, a.razon, a.evidencia,
              a.contesto, a.inicio_en, a.respuesta_en ${donde(alcance)} AND a.estado = ?${desdeAqui.length ? ' AND (a.inicio_en, a.id) < (?, ?)' : ''}
        ORDER BY a.inicio_en DESC, a.id DESC LIMIT ${ASUNTOS_POR_PAGINA + 1}`,
    )
    .bind(...tramo(d.hasta), ...alcance.valores, d.estado, ...desdeAqui)
    .all<FilaLista>();
  const pagina = results.slice(0, ASUNTOS_POR_PAGINA);
  const ultimo = pagina.at(-1);
  return {
    asuntos: pagina.map((f) => ({
      ...f,
      ...partirRazon(f.razon),
      temas: f.temas.split(','),
      evidencia: leerEvidencia(f.evidencia) satisfies Evidencia[],
    })),
    siguiente:
      results.length > ASUNTOS_POR_PAGINA && ultimo ? `${ultimo.inicio_en}|${ultimo.id}` : null,
  };
}
