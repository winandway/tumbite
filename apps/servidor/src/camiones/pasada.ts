import { diaLegible, primerNombre, diasParaElViaje } from '@tumbite/compartido';
import type { Env } from '../env';
import { avisarA, avisarPagadoSinEntregar } from './avisos';
import { guardarError } from '../errores';
import { ErrorDatos } from '../validar';
import { cancelarAcuerdo, trasCancelar } from './cliente';
import {
  MOTIVO_CIERRE_SOLO,
  SQL_FLETE_EN_REVISION,
  acuerdoPorId,
  leerConfig,
  relojDe,
} from './comun';
import { acuerdoALaVista } from './lugarALaVista';
import { borrarDocumentosViejos } from './documentos';
import { borrarFotosDeCargaViejas } from './fotosCarga';
import { avisarRotcPorVencer } from './papelesCamion';
import { cuadrarReservas } from './trato';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. La pasada de Camiones en el reloj, cada hora:
 *
 * - Un flete contratado cuyo día ya pasó sin que nadie marcara la recogida: «¿Llegó tu camión?» a los
 *   dos. Uno en disputa o con un problema abierto no: ya lo está viendo el equipo.
 * - Una carga que venció sin contratar: al cliente, con el dato para publicarla otra vez.
 *
 * - Un flete que nadie recogió siete días después de su día: se cierra solo, la comisión apartada vuelve
 *   al conductor y se les dice a los dos (C-CAMIONES-RESERVA-COMISION). El día antes se les avisa, y sin ese
 *   aviso no se cierra. Uno ya recogido no se cierra solo.
 * - Un flete que el cliente ya pagó al cargar y que no se marcó entregado tres días después de su fecha: les
 *   pregunta a los dos y le llega al equipo, con lo pagado a la vista (C-CAMIONES-CUANDO-PAGA). No se cierra solo.
 * - Los documentos de un flete se borran cuando pasa su plazo (C-CAMIONES-DOCUMENTOS).
 * - El ROTC aprobado de un camión avisa 30 y 7 días antes de vencer (C-CAMIONES-ROTC).
 * - La comisión que quedó a medias (la base ocupada al cobrar o al devolver) se termina.
 *
 * Cada aviso sale UNA vez (la marca se aparta antes de enviar) y el día se cuenta en la hora de la
 * ciudad de recogida. Sin nada que hacer, solo lecturas por índice y cero escrituras: devuelve `null`.
 */
const TOPE = 100;
/** Días después del acordado en que un flete sin recoger se cierra solo. */
export const DIAS_SIN_RECOGER = 7;
/** Días después del acordado en que un flete pagado al cargar y sin entregar le llega al equipo. */
export const DIAS_SIN_ENTREGAR = 3;
/** Lo mínimo entre «Mañana se cierra tu flete» y el cierre. */
const HORAS_DE_AVISO = 23;
/** Ese aviso sale de día, en la hora de la ciudad de recogida: les pide marcar algo hoy. */
const DE_DIA = { desde: 8, hasta: 20 };

export async function pasadaCamiones(
  env: Env,
  db: D1Database,
  ahora: Date = new Date(),
): Promise<{
  atrasados: number;
  cerrados: number;
  porCerrar: number;
  vencidas: number;
  sinEntregar: number;
  comisiones: number;
  documentos: number;
  fotosDeCarga: number;
  rotc: number;
} | null> {
  // Cada paso por su lado: si uno falla, los demás corren igual (sobre todo el del dinero) y el equipo lo ve.
  const intentar = async (paso: string, hacer: () => Promise<number>) => {
    try {
      return await hacer();
    } catch (e) {
      console.error('camiones: pasada', paso, String(e));
      await guardarError(db, 'POST', `/camiones · ${paso}`, e).catch((x: unknown) =>
        console.error('camiones: no se pudo guardar el error', paso, String(x)),
      );
      return 0;
    }
  };
  const hecho = {
    cerrados: await intentar('cerrar', () => cerrarOlvidados(env, db, ahora)),
    porCerrar: await intentar('por-cerrar', () => avisarPorCerrar(env, db, ahora)),
    atrasados: await intentar('atrasados', () => avisarAtrasados(env, db)),
    vencidas: await intentar('vencidas', () => avisarVencidas(env, db)),
    sinEntregar: await intentar('sin-entregar', () => avisarSinEntregar(env, db)),
    comisiones: await intentar('comisiones', () => cuadrarReservas(db)),
    documentos: await intentar('documentos', () => borrarDocumentosViejos(env, db, ahora)),
    fotosDeCarga: await intentar('fotos-de-carga', () => borrarFotosDeCargaViejas(env, db, ahora)),
    rotc: await intentar('rotc', () => avisarRotcPorVencer(env, db, ahora)),
  };
  return Object.values(hecho).some((n) => n > 0) ? hecho : null;
}

/** El día antes de cerrarse solo: a los dos, una vez, para que marquen la recogida si el flete sí se hizo. */
async function avisarPorCerrar(env: Env, db: D1Database, ahora: Date) {
  // Si el equipo lo está revisando, el aviso viejo ya no vale: al terminar se avisa de nuevo.
  await db
    .prepare(
      `UPDATE camiones_acuerdos AS a SET cierre_avisado_en = NULL
        WHERE a.estado = 'aceptado' AND a.paso = 'contratado' AND a.cierre_avisado_en IS NOT NULL
          AND ${SQL_FLETE_EN_REVISION}`,
    )
    .run();
  const { results } = await db
    .prepare(
      `SELECT a.id FROM camiones_acuerdos a
        WHERE a.estado = 'aceptado' AND a.paso = 'contratado' AND a.cierre_avisado_en IS NULL
          AND NOT ${SQL_FLETE_EN_REVISION} AND a.dia < date('now', '-${DIAS_SIN_RECOGER - 1} days')
        ORDER BY a.dia LIMIT ${TOPE}`,
    )
    .all<{ id: string }>();
  let n = 0;
  for (const { id } of results) {
    const a = await acuerdoPorId(db, id);
    if (!a) continue;
    // La consulta cuenta el día en UTC y trae de más: manda el de la ciudad.
    const { hoy, hora } = relojDe(a.zona_horaria ?? 'America/Caracas', ahora);
    if (-diasParaElViaje(a.dia, hoy) < DIAS_SIN_RECOGER) continue;
    if (hora < DE_DIA.desde || hora >= DE_DIA.hasta) continue;
    const r = await db
      .prepare(
        `UPDATE camiones_acuerdos SET cierre_avisado_en = datetime('now')
          WHERE id = ? AND cierre_avisado_en IS NULL AND estado = 'aceptado' AND paso = 'contratado' AND dia = ?`,
      )
      .bind(id, a.dia)
      .run();
    if (Number(r.meta.changes) === 0) continue;
    n++;
    const datos = { tipo: 'camiones_atraso', cargaId: a.carga_id, acuerdoId: a.id };
    const conductor = primerNombre(a.conductor ?? '');
    const cliente = primerNombre(a.cliente ?? '');
    await avisarA(
      env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      {
        titulo: 'Mañana se cierra tu flete',
        cuerpo: `Nadie marcó la recogida de tu flete con ${conductor}, que era para el ${diaLegible(a.dia, 'es')}. Si ya se llevó tu carga, pídele que la marque como recogida o cuéntanos qué pasó desde tu flete.`,
      },
      {
        titulo: 'Your haul closes tomorrow',
        cuerpo: `No one marked the pickup of your haul with ${conductor}, set for ${diaLegible(a.dia, 'en')}. If they already took your load, ask them to mark it as picked up or tell us what happened from your haul.`,
      },
      datos,
    );
    await avisarA(
      env,
      db,
      { id: a.conductor_id, app: 'repartidor' },
      {
        titulo: 'Mañana se cierra tu flete',
        cuerpo: `Nadie marcó la recogida del flete con ${cliente}, que era para el ${diaLegible(a.dia, 'es')}. Si ya tienes la carga, márcala como recogida hoy. Si el flete no se hizo, lo apartado vuelve a tu saldo.`,
      },
      {
        titulo: 'Your haul closes tomorrow',
        cuerpo: `No one marked the pickup of the haul with ${cliente}, set for ${diaLegible(a.dia, 'en')}. If you have the load, mark it as picked up today. If the haul didn’t happen, the amount held goes back to your balance.`,
      },
      datos,
    );
  }
  return n;
}

async function cerrarOlvidados(env: Env, db: D1Database, ahora: Date) {
  const { results } = await db
    .prepare(
      `SELECT a.id FROM camiones_acuerdos a
        WHERE a.estado = 'aceptado' AND a.paso = 'contratado' AND NOT ${SQL_FLETE_EN_REVISION}
          AND a.dia < date('now', '-${DIAS_SIN_RECOGER} days')
          AND a.cierre_avisado_en <= datetime('now', '-${HORAS_DE_AVISO} hours')
        ORDER BY a.dia LIMIT ${TOPE}`,
    )
    .all<{ id: string }>();
  let n = 0;
  for (const { id } of results) {
    const a = await acuerdoPorId(db, id);
    if (
      !a ||
      -diasParaElViaje(a.dia, relojDe(a.zona_horaria ?? 'America/Caracas', ahora).hoy) <=
        DIAS_SIN_RECOGER
    )
      continue;
    try {
      const cerro = await cancelarAcuerdo(db, a, 'equipo', MOTIVO_CIERRE_SOLO, {
        soloSinRecoger: true,
      });
      if (!cerro) continue;
      await trasCancelar(env, db, a).catch((e: unknown) =>
        console.error('camiones: la carga del flete cerrado', id, String(e)),
      );
    } catch (e) {
      // Lo recogieron en este mismo momento: ya no toca cerrarlo. Cualquier otro fallo lo ve el equipo.
      if (e instanceof ErrorDatos) continue;
      console.error('camiones: cerrar un flete sin recoger', id, String(e));
      await guardarError(db, 'POST', '/camiones · cerrar-sin-recoger', e).catch((x: unknown) =>
        console.error('camiones: no se pudo guardar el error', id, String(x)),
      );
      continue;
    }
    n++;
    const datos = { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id };
    const ruta = `${a.recoger} a ${a.entregar}`;
    const rutaEn = `${a.recoger} to ${a.entregar}`;
    const [es, en] = [acuerdoALaVista(a, 'es'), acuerdoALaVista(a, 'en')];
    await avisarA(
      env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      {
        titulo: 'Cerramos tu flete',
        cuerpo: `${ruta}, ${diaLegible(a.dia, 'es')}: nadie marcó la recogida. Si todavía necesitas el camión, publica tu carga con un día nuevo.`,
      },
      {
        titulo: 'We closed your haul',
        cuerpo: `${rutaEn}, ${diaLegible(a.dia, 'en')}: no one marked the pickup. If you still need the truck, post your load with a new day.`,
      },
      datos,
    );
    await avisarA(
      env,
      db,
      { id: a.conductor_id, app: 'repartidor' },
      {
        titulo: 'Cerramos tu flete',
        cuerpo: `${es.recoger} a ${es.entregar}, ${diaLegible(a.dia, 'es')}: nadie marcó la recogida. No se te cobró comisión y lo apartado volvió a tu saldo.`,
      },
      {
        titulo: 'We closed your haul',
        cuerpo: `${en.recoger} to ${en.entregar}, ${diaLegible(a.dia, 'en')}: no one marked the pickup. You were not charged a fee and the amount held is back in your balance.`,
      },
      datos,
      { cerrado: true },
    );
  }
  return n;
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

/** Pagado al cargar y sin entregar: a los dos y al equipo, una sola vez. Nadie lo cancela ni lo cierra solo. */
async function avisarSinEntregar(env: Env, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT a.id FROM camiones_acuerdos a
        WHERE a.estado = 'aceptado' AND a.paso IN ('recogida', 'en_viaje') AND a.cuando_paga != 'al_entregar'
          AND a.sin_entrega_avisado_en IS NULL AND a.dia < date('now', '-${DIAS_SIN_ENTREGAR} days')
          AND (a.pago_carga_avisado_en IS NOT NULL OR a.pago_carga_en IS NOT NULL)
          AND NOT ${SQL_FLETE_EN_REVISION}
        ORDER BY a.dia LIMIT ${TOPE}`,
    )
    .all<{ id: string }>();
  let n = 0;
  for (const { id } of results) {
    const a = await acuerdoPorId(db, id);
    if (!a) continue;
    const r = await db
      .prepare(
        `UPDATE camiones_acuerdos SET sin_entrega_avisado_en = datetime('now')
          WHERE id = ? AND sin_entrega_avisado_en IS NULL AND estado = 'aceptado' AND paso IN ('recogida', 'en_viaje')`,
      )
      .bind(id)
      .run();
    if (Number(r.meta.changes) === 0) continue;
    n++;
    const datos = { tipo: 'camiones_atraso', cargaId: a.carga_id, acuerdoId: a.id };
    await avisarA(
      env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      {
        titulo: '¿Ya llegó tu carga?',
        cuerpo: `Tu flete con ${primerNombre(a.conductor ?? '')} era para el ${diaLegible(a.dia, 'es')} y no está marcado como entregado. Si no ha llegado, cuéntanos qué pasó desde tu flete.`,
      },
      {
        titulo: 'Did your load arrive?',
        cuerpo: `Your haul with ${primerNombre(a.conductor ?? '')} was for ${diaLegible(a.dia, 'en')} and isn’t marked as delivered. If it hasn’t arrived, tell us what happened from your haul.`,
      },
      datos,
    );
    await avisarA(
      env,
      db,
      { id: a.conductor_id, app: 'repartidor' },
      {
        titulo: '¿Ya entregaste la carga?',
        cuerpo: `El flete con ${primerNombre(a.cliente ?? '')} era para el ${diaLegible(a.dia, 'es')}. Si ya la entregaste, márcalo en tu flete.`,
      },
      {
        titulo: 'Did you deliver the load?',
        cuerpo: `The haul with ${primerNombre(a.cliente ?? '')} was for ${diaLegible(a.dia, 'en')}. If you delivered it, mark it in your haul.`,
      },
      datos,
    );
    await avisarPagadoSinEntregar(env, db, a);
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
