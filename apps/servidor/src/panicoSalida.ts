import { conLimite } from '@tumbite/compartido';
import { sha256 } from './cripto';
import type { Ctx } from './sesion';

/**
 * C-EMERGENCIA-SIN-FRENO (27 dic 2026) — todos los países. Cómo salen los avisos de una emergencia: ni
 * una lectura que falla, ni un aviso que se cuelga, ni la app que corta la conexión dejan a alguien sin
 * avisar. El SMS y el aviso al celular salen primero; los correos, detrás, sin esperarlos sin tope.
 */

/** Lo más que la emergencia espera por una consulta que no contesta. */
const ESPERA_BASE_MS = 2_500;
/** Lo más que los correos le ceden el paso al SMS y al aviso al celular. */
const VENTAJA_MS = 1_500;
/** Hasta aquí se da por hecho que los avisos del primer toque todavía están saliendo. */
export const SALIENDO_S = 20;

export const CANALES_PANICO = [
  'equipo_sms',
  'zona_sms',
  'zona_celular',
  'alertas',
  'correo',
] as const;
export type CanalPanico = (typeof CANALES_PANICO)[number];
/**
 * Manda por un canal; nunca lanza. Devuelve a cuántos les salió: 0 = falló (se vuelve a intentar);
 * null = no había a quién o un tope no lo deja (nada que reintentar).
 */
export type Correr = (
  canal: CanalPanico,
  enviar: () => Promise<number | null>,
) => Promise<number | null>;

/** Una consulta de la emergencia: si falla o se cuelga, queda anotado y todo sigue sin ella. */
export function sinFrenar<T>(que: string, consulta: () => Promise<T>): Promise<T | null> {
  const probar = async () => {
    try {
      return await consulta();
    } catch (e) {
      console.error(`emergencia: ${que}`, e);
      return null;
    }
  };
  return conLimite(probar(), ESPERA_BASE_MS, null);
}

export const correrSinMarca: Correr = async (canal, enviar) => {
  try {
    return await enviar();
  } catch (e) {
    console.error(`emergencia: no salió ${canal}`, e);
    return 0;
  }
};

export const claveSalio = (id: string, canal: CanalPanico) => `panico:${id}:salio:${canal}`;

/** Como `correrSinMarca`, pero anota lo resuelto y se salta lo que ya consta. */
export const correrConMarca =
  (
    db: D1Database,
    caso: { id: string; actorId: string },
    yaSalieron: ReadonlySet<string> = new Set(),
  ): Correr =>
  async (canal, enviar) => {
    if (yaSalieron.has(canal)) return 0;
    const n = await correrSinMarca(canal, enviar);
    if (n !== 0)
      await sinFrenar(`la marca de ${canal}`, () =>
        db
          .prepare(
            "INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_salio')",
          )
          .bind(claveSalio(caso.id, canal), caso.actorId)
          .run(),
      );
    return n;
  };

/** Las alertas de la ciudad son solo de los viajes. */
export const canalesDe = (tabla: 'emergencias_viaje' | 'incidentes_repartidor') =>
  CANALES_PANICO.filter((k) => tabla === 'emergencias_viaje' || k !== 'alertas');

/**
 * La clave de UN toque (cabecera `idempotency-key`): la app la repite en cada intento. Sale un número de
 * caso fijo por persona y clave, así la base misma impide el segundo: sin columnas nuevas de las que
 * dependa guardar una emergencia. Sin clave (las apps de antes), `null`.
 */
export async function idDelToque(c: Ctx, actorId: string): Promise<string | null> {
  const clave = c.req.header('idempotency-key') ?? '';
  if (!/^[\w:-]{8,100}$/.test(clave)) return null;
  return (await sha256(`toque:${actorId}:${clave}`)).slice(0, 40);
}

/** Los canales de esa lista de claves que ya constan. */
export const canalesHechos = (id: string, claves: ReadonlySet<string>) =>
  new Set(CANALES_PANICO.filter((k) => claves.has(claveSalio(id, k))));

/** Lo que dura el turno de quien completa. */
const TURNO_S = 30;

/**
 * UN solo turno por caso para completar avisos, lo pida otro toque o el reloj: así nunca salen dos veces.
 * Devuelve lo que ya consta, leído DESPUÉS de tomar el turno; `null` = lo tiene otro. Si no se pudo anotar,
 * `sinTurno` manda (el toque de una persona insiste: mejor dos que ninguno).
 */
export async function tomarTurno(
  db: D1Database,
  caso: { id: string; actorId: string },
  sinTurno: ReadonlySet<string> | null,
): Promise<ReadonlySet<string> | null> {
  const turno = await sinFrenar('el turno para completar los avisos', () =>
    db
      .prepare(
        `INSERT INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_completa')
         ON CONFLICT(clave) DO UPDATE SET creado_en = datetime('now')
          WHERE creado_en <= datetime('now', '-${TURNO_S} seconds')`,
      )
      .bind(`panico:${caso.id}:completa`, caso.actorId)
      .run(),
  );
  if (!turno) return sinTurno;
  if (!turno.meta.changes) return null;
  const f = await sinFrenar('los avisos que ya salieron', () =>
    db
      .prepare(
        'SELECT json_group_array(clave) AS claves FROM flex_avisos WHERE clave IN (SELECT value FROM json_each(?))',
      )
      .bind(JSON.stringify(CANALES_PANICO.map((k) => claveSalio(caso.id, k))))
      .first<{ claves: string }>(),
  );
  return f ? canalesHechos(caso.id, new Set(JSON.parse(f.claves) as string[])) : sinTurno;
}

/**
 * C-TOQUE-SIN-CURSO-SUBE: otro toque sobre un caso que nació sin nada en curso, cuyos avisos completos no
 * habían salido. Toma el turno y devuelve lo que ya consta; `null` = ya salieron todos o los está mandando
 * otro (el reloj completa lo que falte). Si no se pudo anotar el turno, salen: mejor dos que ninguno.
 */
export async function turnoParaTodos(
  db: D1Database,
  caso: { id: string; actorId: string },
  tabla: 'emergencias_viaje' | 'incidentes_repartidor',
): Promise<ReadonlySet<string> | null> {
  const salieron = await tomarTurno(db, caso, new Set());
  return salieron && canalesDe(tabla).every((k) => salieron.has(k)) ? null : salieron;
}

/** Un turno de «Necesito ayuda» vence solo si quien lo tenía murió; los demás esperan un poco más que eso. */
const TURNO_AYUDA_S = 10;
const ESPERA_TURNO_MS = 12_500;
const OTRA_VEZ_MS = 300;

/**
 * Las respuestas «Necesito ayuda» que llegan a la vez al MISMO caso pasan de una en una: la primera avisa y
 * las demás, al entrar, ven que ya salió. Si la base no deja tomar el turno, se avisa igual. `null` = otra
 * lo tuvo todo el rato.
 */
export async function conTurnoDeAyuda<T>(
  db: D1Database,
  caso: { id: string; actorId: string },
  avisar: () => Promise<T>,
): Promise<T | null> {
  const clave = `panico:${caso.id}:turno_ayuda`;
  const mio = crypto.randomUUID();
  const hasta = Date.now() + ESPERA_TURNO_MS;
  for (;;) {
    const turno = await sinFrenar('el turno de «Necesito ayuda»', () =>
      db
        .prepare(
          `INSERT INTO flex_avisos (clave, usuario_id, tipo, ruta_id) VALUES (?, ?, 'panico_turno', ?)
           ON CONFLICT(clave) DO UPDATE SET creado_en = datetime('now'), ruta_id = excluded.ruta_id
            WHERE creado_en <= datetime('now', '-${TURNO_AYUDA_S} seconds')`,
        )
        .bind(clave, caso.actorId, mio)
        .run(),
    );
    if (!turno || turno.meta.changes) break;
    if (Date.now() >= hasta) return null;
    await new Promise((listo) => setTimeout(listo, OTRA_VEZ_MS));
  }
  try {
    return await avisar();
  } finally {
    await sinFrenar('soltar el turno de «Necesito ayuda»', () =>
      db.prepare('DELETE FROM flex_avisos WHERE clave = ? AND ruta_id = ?').bind(clave, mio).run(),
    );
  }
}

/**
 * Otro toque del mismo caso: los canales que ya constan, para completar solo los que faltan (la petición
 * del primero pudo morir después de guardar). `null` = no hay nada que hacer: siguen saliendo, están
 * todos o ya los está completando otro.
 */
export async function avisosQueSalieron(
  db: D1Database,
  caso: { id: string; actorId: string },
  tabla: 'emergencias_viaje' | 'incidentes_repartidor' = 'emergencias_viaje',
): Promise<ReadonlySet<string> | null> {
  const f = await sinFrenar('la edad del caso', () =>
    db
      .prepare(
        `SELECT CAST((julianday('now') - julianday(creado_en)) * 86400 AS INTEGER) AS edad,
                (SELECT json_group_array(clave) FROM flex_avisos WHERE clave IN (SELECT value FROM json_each(?1))) AS claves
           FROM ${tabla} WHERE id = ?2`,
      )
      .bind(JSON.stringify(CANALES_PANICO.map((k) => claveSalio(caso.id, k))), caso.id)
      .first<{ edad: number; claves: string }>(),
  );
  // No se pudo saber: ante la duda, que el aviso llegue.
  if (!f) return new Set();
  const salieron = canalesHechos(caso.id, new Set(JSON.parse(f.claves) as string[]));
  if (Number(f.edad) < SALIENDO_S || canalesDe(tabla).every((k) => salieron.has(k))) return null;
  return tomarTurno(db, caso, salieron);
}

/** Todo en paralelo; los correos arrancan cuando salió lo urgente o, a más tardar, en segundo y medio. */
export async function sacarAvisos(
  urgentes: Promise<unknown>[],
  correos: () => Promise<unknown>,
): Promise<void> {
  const seguro = (t: Promise<unknown>) =>
    t.catch((e: unknown) => console.error('emergencia: un aviso lanzó y no salió', e));
  const primero = Promise.all(urgentes.map(seguro));
  await conLimite(primero, VENTAJA_MS, []);
  await Promise.all([primero, seguro(correos())]);
}

/** Sigue aunque la app corte la conexión y no hace esperar la respuesta. Sin contexto, se espera. */
export async function enSegundoPlano(c: Ctx, trabajo: Promise<unknown>): Promise<void> {
  const seguro = trabajo.catch((e: unknown) => console.error('emergencia: segundo plano', e));
  try {
    c.executionCtx.waitUntil(seguro);
  } catch {
    await seguro;
  }
}

/** La emergencia entera sigue viva si la app corta la conexión antes de la respuesta. */
export function aunqueSeCorte<T>(c: Ctx, trabajo: Promise<T>): Promise<T> {
  try {
    c.executionCtx.waitUntil(trabajo.catch(() => undefined));
  } catch {
    // Sin contexto de ejecución (pruebas): la petición misma lo espera.
  }
  return trabajo;
}
