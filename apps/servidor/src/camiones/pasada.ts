import { diaLegible, primerNombre } from '@tumbite/compartido';
import type { Env } from '../env';
import { avisarA } from './avisos';
import { SQL_FLETE_EN_REVISION, leerConfig, relojDe } from './comun';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. La pasada de Camiones en el reloj, cada hora:
 *
 * - Un flete contratado cuyo día ya pasó sin que nadie marcara la recogida: «¿Llegó tu camión?» a los
 *   dos. Uno en disputa o con un problema abierto no: ya lo está viendo el equipo.
 * - Una carga que venció sin contratar: al cliente, con el dato para publicarla otra vez.
 *
 * Cada aviso sale UNA vez (la marca se aparta antes de enviar) y el día se cuenta en la hora de la
 * ciudad de recogida. Sin nada que hacer, dos lecturas por índice y cero escrituras: devuelve `null`.
 */
const TOPE = 100;

export async function pasadaCamiones(
  env: Env,
  db: D1Database,
): Promise<{ atrasados: number; vencidas: number } | null> {
  const [atrasados, vencidas] = [await avisarAtrasados(env, db), await avisarVencidas(env, db)];
  return atrasados || vencidas ? { atrasados, vencidas } : null;
}

async function avisarAtrasados(env: Env, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.carga_id AS cargaId, a.cliente_id AS clienteId, a.conductor_id AS conductorId, a.dia,
              z.zona_horaria AS zonaHoraria, cl.nombre AS cliente, co.nombre AS conductor
         FROM camiones_acuerdos a
         JOIN zonas z ON z.id = a.zona_id
         JOIN usuarios cl ON cl.id = a.cliente_id
         JOIN usuarios co ON co.id = a.conductor_id
        WHERE a.estado = 'aceptado' AND a.paso = 'contratado' AND a.atraso_avisado_en IS NULL
          AND a.dia < date('now', '+14 hours') AND NOT ${SQL_FLETE_EN_REVISION}
        ORDER BY a.dia LIMIT ${TOPE}`,
    )
    .all<{
      id: string;
      cargaId: string;
      clienteId: string;
      conductorId: string;
      dia: string;
      zonaHoraria: string;
      cliente: string;
      conductor: string;
    }>();
  let n = 0;
  for (const a of results) {
    if (a.dia >= relojDe(a.zonaHoraria).hoy) continue;
    const r = await db
      .prepare(
        `UPDATE camiones_acuerdos SET atraso_avisado_en = datetime('now')
          WHERE id = ? AND atraso_avisado_en IS NULL AND estado = 'aceptado' AND paso = 'contratado'`,
      )
      .bind(a.id)
      .run();
    if (Number(r.meta.changes) === 0) continue;
    n++;
    const datos = { tipo: 'camiones_atraso', cargaId: a.cargaId, acuerdoId: a.id };
    await avisarA(
      env,
      db,
      { id: a.clienteId, app: 'cliente' },
      {
        titulo: '¿Llegó tu camión?',
        cuerpo: `Tu flete con ${primerNombre(a.conductor)} era para el ${diaLegible(a.dia, 'es')}. Si no ha llegado, escríbele o cuéntanos qué pasó desde tu flete.`,
      },
      {
        titulo: 'Did your truck arrive?',
        cuerpo: `Your haul with ${primerNombre(a.conductor)} was for ${diaLegible(a.dia, 'en')}. If it hasn’t arrived, message them or tell us what happened from your haul.`,
      },
      datos,
    );
    await avisarA(
      env,
      db,
      { id: a.conductorId, app: 'repartidor' },
      {
        titulo: '¿Ya recogiste la carga?',
        cuerpo: `El flete con ${primerNombre(a.cliente)} era para el ${diaLegible(a.dia, 'es')}. Si ya la tienes, márcala como recogida. Si no, escríbele al cliente.`,
      },
      {
        titulo: 'Did you pick up the load?',
        cuerpo: `The haul with ${primerNombre(a.cliente)} was for ${diaLegible(a.dia, 'en')}. If you have it, mark it as picked up. If not, message the customer.`,
      },
      datos,
    );
  }
  return n;
}

async function avisarVencidas(env: Env, db: D1Database) {
  const cfg = await leerConfig(db);
  const { results } = await db
    .prepare(
      `SELECT g.id, g.cliente_id AS clienteId, g.que_lleva AS queLleva, g.dia, z.zona_horaria AS zonaHoraria,
              (g.creado_en <= datetime('now', ?1)) AS cumplida
         FROM camiones_cargas g JOIN zonas z ON z.id = g.zona_id
        WHERE g.estado = 'abierta' AND g.vencida_avisada_en IS NULL
          AND (g.dia < date('now', '+14 hours') OR g.creado_en <= datetime('now', ?1))
        ORDER BY g.dia LIMIT ${TOPE}`,
    )
    .bind(`-${cfg.diasAbierta} days`)
    .all<{
      id: string;
      clienteId: string;
      queLleva: string;
      dia: string;
      zonaHoraria: string;
      cumplida: number;
    }>();
  let n = 0;
  for (const g of results) {
    if (!g.cumplida && g.dia >= relojDe(g.zonaHoraria).hoy) continue;
    const r = await db
      .prepare(
        `UPDATE camiones_cargas SET vencida_avisada_en = datetime('now')
          WHERE id = ? AND vencida_avisada_en IS NULL AND estado = 'abierta'`,
      )
      .bind(g.id)
      .run();
    if (Number(r.meta.changes) === 0) continue;
    n++;
    await avisarA(
      env,
      db,
      { id: g.clienteId, app: 'cliente' },
      {
        titulo: 'Tu carga venció sin camión',
        cuerpo: `${g.queLleva}. Publícala otra vez con un día nuevo: tus datos ya están guardados.`,
      },
      {
        titulo: 'Your load expired without a truck',
        cuerpo: `${g.queLleva}. Post it again with a new day: your details are already saved.`,
      },
      { tipo: 'camiones_vencida', cargaId: g.id, accion: 'repetir' },
    );
  }
  return n;
}
