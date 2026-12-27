import { auditorEncendido, cursorDe, faltanDesde } from './avance';
import { aSql, DIA, ESTADOS, type Estado, type Evidencia, HORA, VERSION_REGLAS } from './reglas';
import { leerEvidencia } from './vuelta';

/** Lo que ve el equipo en la pestaña del auditor. Mirar no escribe. */
export type Alcance = { sql: string; valores: unknown[] };
export type Semana = { desde: string; hasta: string };
export const semanaHasta = (ahora: number): Semana => ({
  desde: aSql(ahora - 7 * DIA),
  hasta: aSql(ahora),
});

/**
 * De dónde salen el número y su lista: una sola pieza, para que cada número sea igual a las filas que
 * abre. Entra en la semana el asunto que empezó en ella o que cambió de estado en ella: así se ve el
 * viejo que se reabrió. Las cuentas de prueba quedan fuera.
 */
const tramo = (s: Semana) => [s.desde, s.hasta, s.desde, s.hasta];
const donde = (alcance: Alcance) =>
  `FROM auditor_asuntos a
     JOIN camila_personas p ON p.id = a.persona_id
     LEFT JOIN usuarios u ON u.id = p.usuario_id
    WHERE ((a.inicio_en >= ? AND a.inicio_en <= ?) OR (a.estado_en >= ? AND a.estado_en <= ?))
      AND COALESCE(u.es_prueba, 0) = 0${alcance.sql}`;

/** Sin una vuelta que avance en estas horas, con mensajes por leer, está detenido. */
const HORAS_DETENIDO = 3;

export async function resumenAuditor(db: D1Database, alcance: Alcance, ahora = Date.now()) {
  const semana = semanaHasta(ahora);
  const { results } = await db
    .prepare(
      `SELECT a.estado, COUNT(*) AS n, SUM(a.comprobable) AS comprobables ${donde(alcance)}
        GROUP BY a.estado`,
    )
    .bind(...tramo(semana), ...alcance.valores)
    .all<{ estado: string; n: number; comprobables: number }>();
  const de = (e: Estado) => results.find((f) => f.estado === e);
  const suma = (campo: 'n' | 'comprobables') =>
    results.reduce((t, f) => t + Number(campo === 'n' ? f.n : f.comprobables), 0);
  const cursor = await cursorDe(db, ahora);
  const [encendido, faltan, ultima] = await Promise.all([
    auditorEncendido(db),
    faltanDesde(db, cursor, ahora),
    db
      .prepare('SELECT en AS vuelta, ultimo_en AS leido FROM auditor_avance WHERE id = 1')
      .first<{ vuelta: string; leido: string }>(),
  ]);
  const viejo = aSql(ahora - HORAS_DETENIDO * HORA);
  return {
    encendido,
    reglas: VERSION_REGLAS,
    ...semana,
    total: suma('n'),
    comprobables: suma('comprobables'),
    estados: ESTADOS.map((estado) => ({ estado, cuantos: Number(de(estado)?.n ?? 0) })),
    marcha: {
      leidoHasta: ultima?.leido ?? null,
      faltan: faltan.faltan,
      faltanDesde: faltan.desde,
      detenido:
        encendido &&
        faltan.desde !== null &&
        faltan.desde < viejo &&
        (ultima?.vuelta ?? '') < viejo,
    },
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

/** Los asuntos de un estado, lo más nuevo arriba. `antes`: el último que ya se mostró. */
export async function asuntosDe(
  db: D1Database,
  alcance: Alcance,
  d: Semana & { estado: Estado; antes?: { inicio: string; id: string } | null },
) {
  const sigue = d.antes ? ' AND (a.inicio_en, a.id) < (?, ?)' : '';
  const { results } = await db
    .prepare(
      `SELECT a.id, a.persona_id, p.nombre, a.canal, a.tema, a.temas, a.estado, a.razon, a.evidencia,
              a.contesto, a.inicio_en, a.respuesta_en ${donde(alcance)} AND a.estado = ?${sigue}
        ORDER BY a.inicio_en DESC, a.id DESC LIMIT ${ASUNTOS_POR_PAGINA + 1}`,
    )
    .bind(
      ...tramo(d),
      ...alcance.valores,
      d.estado,
      ...(d.antes ? [d.antes.inicio, d.antes.id] : []),
    )
    .all<FilaLista>();
  const pagina = results.slice(0, ASUNTOS_POR_PAGINA);
  const ultimo = pagina.at(-1);
  return {
    asuntos: pagina.map((f) => ({
      ...f,
      temas: f.temas.split(','),
      evidencia: leerEvidencia(f.evidencia) satisfies Evidencia[],
    })),
    siguiente:
      results.length > ASUNTOS_POR_PAGINA && ultimo
        ? { inicio: ultimo.inicio_en, id: ultimo.id }
        : null,
  };
}
