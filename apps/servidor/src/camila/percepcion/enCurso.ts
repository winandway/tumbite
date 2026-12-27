import type { Env } from '../../env';
import { nuevoId } from '../../cripto';
import { guardarError } from '../../errores';
import { enviarPorCanal } from '../canales';
import { recibirMensaje } from '../cerebro';
import { reabrirSiVuelve } from '../cierreCasos';
import { formatoDeChat } from '../formatoChat';
import { type Contexto, abrirCaso } from '../herramientas';
import { type Persona, humanoActivo, personaPorId, sentenciaMensaje } from '../memoria';
import { escucharAudio } from './escucha';

/**
 * C-CAMILA-AUDIO-SIN-ESPERA (27 dic 2026) — todos los países. Oír una nota de voz tarda, y quien manda el
 * aviso no espera para siempre: si corta la conexión, el trabajo se cancela a la mitad y el mensaje, ya
 * marcado como recibido, no se vuelve a mirar. Por eso el audio se APUNTA, el aviso se contesta enseguida y
 * el trabajo sigue aparte, donde la plataforma da 30 segundos como máximo. En dos pasos:
 * - OÍR, 27 s como mucho: 4 de los datos del archivo + 8 de bajarlo (whatsappMedia.ts) + 15 de transcribir
 *   (TOPE_TRANSCRIBIR_MS). Lo oído se guarda antes de contestar: retomar no lo paga otra vez.
 * - CONTESTAR: sigue enseguida solo si oír tardó SIGUE_MS o menos; si no, suelta la reserva y lo hace el
 *   reloj en su vuelta siguiente, con sus propios 30 s.
 * Uno solo lo atiende a la vez: la reserva se toma con una escritura, vence a los RESERVA_MIN minutos (el peor
 * caso por topes son 98 s: 8 de ráfaga + 80 del modelo + 10 de envío) y se comprueba justo antes de contestar.
 * Tras VUELTAS vueltas ya no se usa el motor ni el modelo: se le pide mandarlo otra vez y queda un caso.
 */
export const RESERVA_MIN = 3;
export const VUELTAS = 2;
/** Tomas en total, contando las de la frase fija. En la siguiente se abre su caso y se quita. */
export const TOMAS_MAX = 6;
export const SIGUE_MS = 5_000;

/** Lo que oye quien no recibió respuesta a tiempo. Es cierta se haya podido oír su audio o no. */
export const NO_LLEGUE_A_CONTESTAR = {
  es: 'Tu audio me llegó, pero no alcancé a contestarte. ¿Me lo mandas otra vez, o me escribes lo principal?',
  en: 'Your voice message arrived, but I did not get to answer you. Could you send it again, or type the main point?',
};

/** Otro tomó este audio: el que perdió la reserva no guarda ni manda nada más. */
class ReservaPerdida extends Error {}

type Fila = {
  persona_id: string;
  media_id: string | null;
  mensaje_id: string;
  marca: string;
  oido: number;
  texto: string | null;
  tomas: number;
};

/** Apunta el audio y deja su mensaje «en_curso»: solo pasa a «ok» cuando se termina de atender. */
export async function apuntarAudio(
  db: D1Database,
  a: { wamid: string; personaId: string; mediaId: string | undefined; marca: string },
) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO whatsapp_en_curso (wamid, persona_id, media_id, mensaje_id, marca)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(a.wamid, a.personaId, a.mediaId ?? null, nuevoId(), a.marca)
    .run();
}

const medioDe = (f: Fila) =>
  f.media_id && /^[A-Za-z0-9_-]{1,80}$/.test(f.media_id)
    ? { tipo: 'audio', id: f.media_id }
    : undefined;

/** Atiende un audio apuntado. Si otro lo tiene reservado o ya terminó, no hace nada. */
export async function atenderAudio(
  env: Env,
  db: D1Database,
  wamid: string,
  reloj: () => number = Date.now,
): Promise<boolean> {
  const inicio = reloj();
  const reserva = nuevoId();
  const f = await db
    .prepare(
      `UPDATE whatsapp_en_curso SET reserva = ?1, reservado_en = datetime('now'), tomas = tomas + 1
        WHERE wamid = ?2
          AND (reserva IS NULL OR reservado_en <= datetime('now', '-${RESERVA_MIN} minutes'))
        RETURNING persona_id, media_id, mensaje_id, marca, oido, texto, tomas`,
    )
    .bind(reserva, wamid)
    .first<Fila>();
  if (!f) return false;
  /** Renueva la reserva; si ya es de otro, corta aquí mismo. */
  const sigueMio = async () => {
    const r = await db
      .prepare(
        "UPDATE whatsapp_en_curso SET reservado_en = datetime('now') WHERE wamid = ? AND reserva = ?",
      )
      .bind(wamid, reserva)
      .run();
    if (!r.meta.changes) throw new ReservaPerdida();
  };
  const terminar = async () => {
    await db.batch([
      db
        .prepare(
          `UPDATE whatsapp_entrantes SET estado = 'ok' WHERE wamid = ?1 AND estado = 'en_curso'
              AND EXISTS (SELECT 1 FROM whatsapp_en_curso WHERE wamid = ?1 AND reserva = ?2)`,
        )
        .bind(wamid, reserva),
      db
        .prepare('DELETE FROM whatsapp_en_curso WHERE wamid = ? AND reserva = ?')
        .bind(wamid, reserva),
    ]);
    return true;
  };
  try {
    const persona = await personaPorId(db, f.persona_id);
    if (!persona) return await terminar();
    // ¿Una vuelta cortada alcanzó a guardar su mensaje, o hasta la respuesta?
    const guardado = await db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM camila_mensajes r WHERE r.persona_id = m.persona_id
                  AND r.canal = 'whatsapp' AND r.autor <> 'persona' AND r.rowid > m.rowid) AS contestado
           FROM camila_mensajes m WHERE m.id = ?`,
      )
      .bind(f.mensaje_id)
      .first<{ contestado: number }>();
    if (guardado?.contestado) {
      // No se sabe si esa respuesta salió: no se manda otra vez, y el equipo lo ve en su caso.
      await casoDelAudio(env, db, persona, f);
      return await terminar();
    }
    if (f.tomas > TOMAS_MAX) {
      // Ni la frase fija se pudo terminar: lo ve el equipo en su caso, y nunca se queda dando vueltas.
      await guardarError(
        db,
        'WHATSAPP',
        'whatsapp/audio',
        new Error(`un audio se quedó sin contestar tras ${TOMAS_MAX} tomas`),
      );
      await casoDelAudio(env, db, persona, f).catch((e: unknown) =>
        guardarError(db, 'WHATSAPP', 'whatsapp/audio', e),
      );
      return await terminar();
    }
    if (f.tomas > VUELTAS) {
      await pedirloOtraVez(env, db, persona, f, Boolean(guardado), sigueMio);
      return await terminar();
    }
    let texto = f.texto;
    if (!f.oido) {
      texto = (await escucharAudio(env, db, persona, f.media_id ?? undefined)).texto;
      const tardo = reloj() - inicio;
      const sigue = tardo <= SIGUE_MS;
      // Al soltarla, oír no gasta una vuelta: la de contestar es la misma.
      const r = await db
        .prepare(
          `UPDATE whatsapp_en_curso SET oido = 1, texto = ?1, reservado_en = datetime('now')
                  ${sigue ? '' : ', reserva = NULL, tomas = tomas - 1'}
            WHERE wamid = ?2 AND reserva = ?3`,
        )
        .bind(texto, wamid, reserva)
        .run();
      if (!r.meta.changes) return false;
      if (!sigue) return true;
    } else await sigueMio();
    const r = await recibirMensaje(env, db, persona, 'whatsapp', texto ?? f.marca, {
      mensajeId: f.mensaje_id,
      yaGuardado: Boolean(guardado),
      antesDeContestar: sigueMio,
      medioWa: medioDe(f),
      // Un número sin cuenta se atiende como visitante: sin herramientas ni datos de cuenta.
      sinCuenta: !persona.usuario_id,
    });
    // La respuesta no salió, o insiste con un audio que no se entiende y la frase no se repite: lo ve el equipo.
    if (r.salida?.enviado === false || (r.silencio === 'repetido' && !texto))
      await casoDelAudio(env, db, persona, { ...f, texto });
    return await terminar();
  } catch (e) {
    if (e instanceof ReservaPerdida) return false;
    // Falló sin cortarse: se suelta para que el reloj lo retome en su vuelta siguiente.
    await db
      .prepare('UPDATE whatsapp_en_curso SET reserva = NULL WHERE wamid = ? AND reserva = ?')
      .bind(wamid, reserva)
      .run()
      .catch(() => undefined);
    throw e;
  }
}

/**
 * Lo ve el equipo: se suma al caso que la persona ya tenga abierto (al final: el principio del resumen dice si es
 * de Flex y de qué empresa) y, si no tiene, se abre uno. Al sumarse a uno
 * que Camila puede cerrar sola («no_supo», «sin_permiso_ia») le cambia el motivo: este audio lo mira una persona.
 */
async function casoDelAudio(env: Env, db: D1Database, persona: Persona, f: Fila) {
  const idioma = persona.idioma === 'en' ? 'en' : 'es';
  const texto = f.texto ?? f.marca;
  const linea = (
    idioma === 'en' ? `Voice message not answered: ${texto}` : `Audio sin contestar: ${texto}`
  )
    .replace(/\s+/g, ' ')
    .slice(0, 160);
  const sumado = await db
    .prepare(
      `UPDATE camila_casos SET
          resumen = CASE WHEN instr(resumen, ?1) > 0 THEN resumen ELSE substr(resumen, 1, 597 - length(?1)) || ' · ' || ?1 END,
          motivo = CASE WHEN motivo IN ('sin_permiso_ia', 'no_supo') THEN 'ayuda' ELSE motivo END
        WHERE id = (SELECT id FROM camila_casos WHERE persona_id = ?2 AND estado = 'abierto'
                     ORDER BY creado_en DESC LIMIT 1)`,
    )
    .bind(linea, persona.id)
    .run();
  if (!sumado.meta.changes)
    await abrirCaso({ env, db, persona, idioma, pregunta: texto } as Contexto, linea);
}

/** Se agotaron las vueltas: sin motor ni modelo, para que esto siempre quepa. */
async function pedirloOtraVez(
  env: Env,
  db: D1Database,
  persona: Persona,
  f: Fila,
  guardado: boolean,
  sigueMio: () => Promise<void>,
) {
  await sigueMio();
  const medio = medioDe(f);
  if (!guardado)
    await db.batch([
      sentenciaMensaje(db, {
        id: f.mensaje_id,
        personaId: persona.id,
        canal: 'whatsapp',
        autor: 'persona',
        texto: f.texto ?? f.marca,
      }),
      ...(medio
        ? [
            db
              .prepare('INSERT INTO soporte_medios_wa (mensaje_id,tipo,media_id) VALUES (?,?,?)')
              .bind(f.mensaje_id, medio.tipo, medio.id),
          ]
        : []),
      // Lo mismo que hace `recibirMensaje` al entrar un mensaje: sin esto el equipo contestaría por otro canal.
      reabrirSiVuelve(db, persona.id),
      db
        .prepare(
          "UPDATE camila_personas SET mensajes = mensajes + 1, canal_ultimo = 'whatsapp', actualizado_en = datetime('now') WHERE id = ?",
        )
        .bind(persona.id),
    ]);
  await casoDelAudio(env, db, persona, f);
  // Lo está atendiendo una persona del equipo: Camila no se mete en su conversación, y su caso está abierto.
  if (humanoActivo(persona)) return;
  const respuesta = formatoDeChat(
    persona.idioma === 'en' || persona.idioma === 'zh'
      ? NO_LLEGUE_A_CONTESTAR.en
      : NO_LLEGUE_A_CONTESTAR.es,
  );
  await sigueMio();
  await sentenciaMensaje(db, {
    personaId: persona.id,
    canal: 'whatsapp',
    autor: 'camila',
    texto: respuesta,
    herramienta: 'audio_sin_contestar',
  }).run();
  const salida = await enviarPorCanal(env, db, persona, 'whatsapp', respuesta);
  if (!salida.enviado)
    await guardarError(
      db,
      'WHATSAPP',
      'whatsapp/audio',
      new Error(`no salió: ${salida.motivo ?? 'sin motivo'}`),
    );
}

/** Cuántos retoma el reloj en una vuelta: varias notas seguidas de una persona se contestan juntas. */
const POR_VUELTA = 3;

/**
 * La pasada del reloj: retoma los audios sueltos o con la reserva vencida, los más viejos primero. Sin nada
 * pendiente es una lectura y ninguna escritura. Devuelve cuántos atendió.
 */
export async function retomarAudios(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT wamid FROM whatsapp_en_curso
        WHERE (reserva IS NULL AND (tomas > 0 OR oido = 1 OR creado_en <= datetime('now', '-1 minutes')))
           OR reservado_en <= datetime('now', '-${RESERVA_MIN} minutes')
        ORDER BY creado_en LIMIT ${POR_VUELTA}`,
    )
    .all<{ wamid: string }>();
  const atendidos = await Promise.all(
    results.map((x) =>
      // Uno que falla no frena a los demás.
      atenderAudio(env, db, x.wamid).catch(async (e: unknown) => {
        await guardarError(db, 'WHATSAPP', 'whatsapp/audio', e).catch(() => undefined);
        return false;
      }),
    ),
  );
  return atendidos.filter(Boolean).length;
}

/**
 * El reloj de producción corta su llamada a los 25 s: lo de los audios va aparte de sus tareas, con sus propios
 * 30 s, y nunca las demora. Sin contexto de ejecución (pruebas) se espera.
 */
export async function audiosConElReloj(c: {
  env: Env;
  executionCtx: Pick<ExecutionContext, 'waitUntil'>;
}) {
  const db = c.env.DB;
  if (!db) return;
  const trabajo = retomarAudios(c.env, db).catch((e: unknown) =>
    guardarError(db, 'WHATSAPP', 'whatsapp/audio', e).catch(() => undefined),
  );
  try {
    c.executionCtx.waitUntil(trabajo);
  } catch {
    await trabajo;
  }
}
