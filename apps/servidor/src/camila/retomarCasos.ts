import type { Env } from '../env';
import { cerrarLoQueCamilaResolvio, recibirMensaje } from './cerebro';
import { esRespuestaAutomatica, soloEmojis } from './frecuentes';
import { cortesiaDe } from './identidad';
import {
  type Canal,
  canalesParaElModelo,
  mensajePermitido,
  humanoActivo,
  personaPorId,
  sigueSiendoSuCelular,
} from './memoria';
import { SIN_RESPUESTA } from './rafaga';

/**
 * C-CAMILA-RETOMA (12 dic 2026, Richard vía Gerencia: «responder y ver qué ticket puede cerrar para que
 * no se vea la cantidad allí, esa alarmante de 29») — todos los países. Los casos que Camila pasó al
 * equipo solo porque no podía contestar (sin permiso de IA, o «no supo») se vuelven a mirar con lo que
 * sabe hoy:
 * - cada caso UNA sola vez (tabla camila_casos_retomados), de a LOTE_RETOMA por vuelta;
 * - nunca si una persona del equipo ya escribió en ese hilo después de abrirse el caso, ni si lo tiene
 *   tomado;
 * - por WhatsApp, solo dentro de las 24 horas de Meta (fuera de esa ventana no se manda texto libre);
 * - si Camila lo contesta de verdad, la respuesta sale y el caso se cierra; si no, no dice nada y el
 *   caso sigue para el equipo. Solo se le pasa lo escrito en canales que pueden salir al proveedor;
 * - C-CAMILA-CIERRA-SOLA: lo YA resuelto se cierra sin mandar nada, en cualquier ventana. Cuenta como
 *   resuelto que, después de la última respuesta del equipo, la persona solo dijo «gracias», «ok», una
 *   despedida o una carita; o que en todo el caso no haya ninguna pregunta (solo eso, respuestas
 *   automáticas de otro negocio o el mensaje del código de verificación). Un «hola» suelto no cierra.
 */
/** ¿Este mensaje no pide nada? (un saludo suelto sí pide: quiere algo). */
export function noPideNada(texto: string) {
  const t = texto.trim();
  if (!t) return true;
  const c = cortesiaDe(t);
  return (
    (c !== null && c !== 'saludo') ||
    soloEmojis(t) ||
    esRespuestaAutomatica(t) ||
    /^(mi c[oó]digo divoox|my divoox code)\b/i.test(t) ||
    // Un número suelto (un teléfono, una cédula) es un dato, no una pregunta.
    /^[\d\s+\-().•]{6,}$/.test(t)
  );
}
/** Así queda anotado el caso que cerró solo porque era el contestador automático de un negocio. */
export const CERRADO_AUTOMATICO = 'respuesta_automatica';

/**
 * C-CAMILA-AUTOMATICO-CIERRA (12 dic 2026, Richard: «Camila debe saber que ese WhatsApp envió un mensaje
 * automático… lo lee y lo cierra»): al llegar un contestador automático, cierra sin contestar los casos
 * abiertos de esa persona (sin permiso de IA o «no supo») donde nada de lo que escribió pide algo y al
 * menos un mensaje es un contestador. Si después escribe algo propio, se atiende como siempre.
 */
export async function cerrarSiEraContestador(db: D1Database, personaId: string) {
  const { results: casos } = await db
    .prepare(
      `SELECT id, creado_en FROM camila_casos
        WHERE persona_id = ? AND estado = 'abierto' AND motivo IN ('sin_permiso_ia', 'no_supo')`,
    )
    .bind(personaId)
    .all<{ id: string; creado_en: string }>();
  let cerrados = 0;
  for (const k of casos) {
    const { results: suyos } = await db
      .prepare(
        `SELECT texto FROM camila_mensajes WHERE persona_id = ? AND autor = 'persona'
            AND creado_en >= datetime(?, '-5 minutes') ORDER BY creado_en, rowid LIMIT 20`,
      )
      .bind(personaId, k.creado_en)
      .all<{ texto: string }>();
    const equipo = await db
      .prepare(
        "SELECT 1 FROM camila_mensajes WHERE persona_id = ? AND autor = 'equipo' AND creado_en >= ? LIMIT 1",
      )
      .bind(personaId, k.creado_en)
      .first();
    if (equipo || !suyos.some((x) => esRespuestaAutomatica(x.texto))) continue;
    if (!suyos.every((x) => noPideNada(x.texto))) continue;
    const r = await db
      .prepare(
        "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ? WHERE id = ? AND estado = 'abierto'",
      )
      .bind(CERRADO_AUTOMATICO, k.id)
      .run();
    cerrados += r.meta.changes ?? 0;
  }
  return cerrados;
}

export const LOTE_RETOMA = 10;
/** Por caso: la marca, la respuesta, el cierre y el resumen. */
export const PRESUPUESTO_RETOMA = LOTE_RETOMA * 5;

type Fila = {
  id: string;
  persona_id: string;
  canal: string;
  creado_en: string;
  equipo_en: string | null;
  en_ventana: number;
};

export type ResultadoRetoma = {
  revisados: number;
  contestados: number;
  /** Ya resueltos: se cerraron sin mandar nada. */
  resueltos: number;
  /** Solo llegó el contestador automático de un negocio: se cerraron sin mandar nada. */
  automaticos: number;
  alEquipo: number;
};

export async function retomarCasosDeCamila(env: Env, db: D1Database): Promise<ResultadoRetoma> {
  const { results } = await db
    .prepare(
      `SELECT k.id, k.persona_id, p.canal_ultimo AS canal, k.creado_en,
              (SELECT MAX(m.creado_en) FROM camila_mensajes m WHERE m.persona_id = k.persona_id
                  AND m.autor = 'equipo' AND m.creado_en >= k.creado_en) AS equipo_en,
              EXISTS (SELECT 1 FROM camila_mensajes m WHERE m.persona_id = k.persona_id AND m.canal = 'whatsapp'
                  AND m.autor = 'persona' AND m.creado_en > datetime('now', '-23 hours')) AS en_ventana
         FROM camila_casos k INDEXED BY camila_casos_abiertos
         JOIN camila_personas p ON p.id = k.persona_id
        WHERE k.estado = 'abierto' AND k.motivo IN ('sin_permiso_ia', 'no_supo')
          AND NOT EXISTS (SELECT 1 FROM camila_casos_retomados r WHERE r.caso_id = k.id)
        ORDER BY k.creado_en LIMIT ?`,
    )
    .bind(LOTE_RETOMA)
    .all<Fila>();
  const r: ResultadoRetoma = {
    revisados: results.length,
    contestados: 0,
    resueltos: 0,
    automaticos: 0,
    alEquipo: 0,
  };
  for (const f of results) {
    const marcar = (resultado: string) =>
      db
        .prepare(
          'INSERT INTO camila_casos_retomados (caso_id, resultado) VALUES (?, ?) ON CONFLICT(caso_id) DO NOTHING',
        )
        .bind(f.id, resultado)
        .run();
    // La marca va primero: si algo falla a mitad, el caso no se vuelve a intentar (nunca dos respuestas).
    const marca = await marcar('al_equipo');
    if (!marca.meta.changes) continue;
    const persona = await personaPorId(db, f.persona_id);
    if (!persona || humanoActivo(persona)) {
      r.alEquipo++;
      continue;
    }
    // Lo que escribió desde un poco antes de abrirse el caso (o desde la última respuesta del equipo).
    const { results: suyos } = await db
      .prepare(
        `SELECT id, texto, canal, herramienta FROM camila_mensajes
          WHERE persona_id = ? AND autor = 'persona'
            AND creado_en >= COALESCE(?, datetime(?, '-5 minutes'))
          ORDER BY creado_en, rowid LIMIT 20`,
      )
      .bind(f.persona_id, f.equipo_en, f.creado_en)
      .all<{ id: string; texto: string; canal: Canal; herramienta: string | null }>();
    const resuelto = f.equipo_en
      ? suyos.length > 0 && suyos.every((x) => noPideNada(x.texto))
      : suyos.every((x) => noPideNada(x.texto));
    if (resuelto) {
      // C-CAMILA-AUTOMATICO-CIERRA: si lo único que llegó fue el contestador de un negocio, queda
      // anotado así (falsa alarma de soporte); el equipo lo ve en el caso cerrado.
      const automatico = !f.equipo_en && suyos.some((x) => esRespuestaAutomatica(x.texto));
      await db.batch([
        db
          .prepare(
            "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ? WHERE id = ? AND estado = 'abierto'",
          )
          .bind(automatico ? CERRADO_AUTOMATICO : 'camila', f.id),
        db
          .prepare('UPDATE camila_casos_retomados SET resultado = ? WHERE caso_id = ?')
          .bind(automatico ? 'automatico' : 'resuelto', f.id),
      ]);
      if (automatico) r.automaticos++;
      else r.resueltos++;
      continue;
    }
    // Lo que se le pasa a Camila es lo que la persona escribió (sin contestadores ni stickers).
    // C-CAMILA-SOPORTE-SIN-PERMISO: lo de WhatsApp, la web y el correo viaja siempre; lo que escribió DENTRO de
    // una app sin el permiso de la app, no: si era lo único, el caso queda para el equipo.
    const canales = canalesParaElModelo(persona);
    const paraCamila = suyos.filter(
      (x) => x.herramienta !== SIN_RESPUESTA && mensajePermitido(canales, x),
    );
    const ultimo = paraCamila.at(-1);
    // Ya le escribió alguien del equipo, o por WhatsApp pasó la ventana de 24 horas: queda al equipo.
    // O el celular dejó de ser el de su cuenta: a ese número no se le cuenta nada de ella.
    if (
      !ultimo ||
      f.equipo_en ||
      (f.canal === 'whatsapp' &&
        (!Number(f.en_ventana) || !(await sigueSiendoSuCelular(db, persona))))
    ) {
      r.alEquipo++;
      continue;
    }
    const texto = paraCamila
      .map((x) => x.texto)
      .join('\n')
      .slice(-2000);
    const canal = f.canal === 'whatsapp' || f.canal === 'app' || f.canal === 'web' ? f.canal : null;
    const res = canal
      ? await recibirMensaje(env, db, persona, canal, texto, {
          retomar: { mensajeId: ultimo.id },
          // Lo que se le pasa de la app ya salió permitido: por su permiso o por la línea que vio.
          ...(canal === 'app' && ultimo.herramienta ? { avisoIa: ultimo.herramienta } : {}),
        }).catch((e: unknown) => {
          console.error('camila retoma: falló', f.id, e);
          return null;
        })
      : null;
    if (res?.respuesta && res.salida?.enviado !== false) {
      // El cerebro ya cerró lo suyo; por si el caso era de otro motivo de los que ella cierra.
      await cerrarLoQueCamilaResolvio(db, persona);
      await db
        .prepare("UPDATE camila_casos_retomados SET resultado = 'contestado' WHERE caso_id = ?")
        .bind(f.id)
        .run();
      r.contestados++;
    } else r.alEquipo++;
  }
  return r;
}
