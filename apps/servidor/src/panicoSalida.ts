import { conLimite } from '@tumbite/compartido';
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

/**
 * Otro toque del mismo caso: los canales que ya constan, para completar solo los que faltan (la petición
 * del primero pudo morir después de guardar). `null` = no hay nada que hacer: siguen saliendo, están
 * todos o ya los está completando otro toque.
 */
export async function avisosQueSalieron(
  db: D1Database,
  caso: { id: string; actorId: string },
): Promise<ReadonlySet<string> | null> {
  const f = await sinFrenar('los avisos que ya salieron', () =>
    db
      .prepare(
        `SELECT CAST((julianday('now') - julianday(creado_en)) * 86400 AS INTEGER) AS edad,
                (SELECT json_group_array(clave) FROM flex_avisos WHERE clave IN (SELECT value FROM json_each(?1))) AS claves
           FROM emergencias_viaje WHERE id = ?2`,
      )
      .bind(JSON.stringify(CANALES_PANICO.map((k) => claveSalio(caso.id, k))), caso.id)
      .first<{ edad: number; claves: string }>(),
  );
  // No se pudo saber: ante la duda, que el aviso llegue.
  if (!f) return new Set();
  const claves = new Set(JSON.parse(f.claves) as string[]);
  const salieron = new Set(CANALES_PANICO.filter((k) => claves.has(claveSalio(caso.id, k))));
  if (Number(f.edad) < SALIENDO_S || salieron.size === CANALES_PANICO.length) return null;
  const turno = await sinFrenar('el turno para completar los avisos', () =>
    db
      .prepare(
        "INSERT OR IGNORE INTO flex_avisos (clave, usuario_id, tipo) VALUES (?, ?, 'panico_completa')",
      )
      .bind(`panico:${caso.id}:completa:${Math.floor(Number(f.edad) / SALIENDO_S)}`, caso.actorId)
      .run(),
  );
  return turno && !turno.meta.changes ? null : salieron;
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
