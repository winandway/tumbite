import type { Env } from '../env';
import { recibirMensaje } from './cerebro';
import { abrirCaso } from './herramientas';
import {
  type Canal,
  canalesParaElModelo,
  leerAjustes,
  mensajePermitido,
  personaPorId,
  sigueSiendoSuCelular,
} from './memoria';
import { SIN_RESPUESTA } from './rafaga';
import { noPideNada } from './retomarCasos';

/**
 * C-CAMILA-NADIE-SIN-RESPUESTA (27 dic 2026) — todos los países, todos los canales. Cuando el equipo contesta,
 * Camila se calla 12 horas. Si la persona escribía en ese rato y nadie seguía, al pasar las 12 horas nadie
 * retomaba su mensaje: quedaba sin dueño para siempre. Ahora, al vencer ese rato, se mira UNA vez:
 * - si lo último no pide nada («gracias», una carita), no se le escribe;
 * - si Camila lo sabe contestar, sale su respuesta;
 * - si no (un audio, una foto, no sabe, fuera de las 24 horas de WhatsApp), queda un caso abierto del equipo.
 * La vuelta de cada hora lo busca hasta VENTANA_HORAS después: lo de antes de publicarse no se remueve.
 */
export const LOTE_VENCIDAS = 10;
export const VENTANA_HORAS = 6;
/** Por persona: soltarla, la respuesta, su resumen y el caso. */
export const PRESUPUESTO_VENCIDAS = LOTE_VENCIDAS * 5;

/** Un número suelto casi siempre contesta lo que el equipo pidió (un teléfono, una referencia): es del equipo. */
const SOLO_NUMERO = /^[\d\s+\-().•]{4,}$/;
/** Lo que no son palabras suyas: «(mandó un audio)», «[Captura enviada]». Lo mira una persona. */
const SOLO_ARCHIVO = /^(?:\((?:mandó|sent) [^)]*\)|\[[^\]]*\])$/;

export type ResultadoTrasEquipo = { mirados: number; contestados: number; alEquipo: number };

export async function retomarTrasEquipo(env: Env, db: D1Database): Promise<ResultadoTrasEquipo> {
  const { results } = await db
    .prepare(
      `SELECT id, humano_hasta FROM camila_personas INDEXED BY camila_personas_humano
        WHERE humano_hasta > datetime('now', '-${VENTANA_HORAS} hours') AND humano_hasta <= datetime('now')
        ORDER BY humano_hasta LIMIT ?`,
    )
    .bind(LOTE_VENCIDAS)
    .all<{ id: string; humano_hasta: string }>();
  const r: ResultadoTrasEquipo = { mirados: 0, contestados: 0, alEquipo: 0 };
  for (const f of results) {
    // Soltarla va primero y es la marca: si algo falla a mitad, no se le contesta dos veces. Si el equipo la
    // tomó otra vez en este instante, el valor ya es otro y no se toca.
    const suelta = await db
      .prepare(
        'UPDATE camila_personas SET humano_hasta = NULL, humano_id = NULL WHERE id = ? AND humano_hasta = ?',
      )
      .bind(f.id, f.humano_hasta)
      .run();
    if (!suelta.meta.changes) continue;
    r.mirados++;
    try {
      const como = await atender(env, db, f.id, f.humano_hasta);
      if (como === 'contestado') r.contestados++;
      if (como === 'al_equipo') r.alEquipo++;
    } catch (e) {
      console.error('camila tras el equipo: falló', f.id, e);
    }
  }
  return r;
}

async function atender(
  env: Env,
  db: D1Database,
  personaId: string,
  hasta: string,
): Promise<'nada' | 'contestado' | 'al_equipo'> {
  const persona = await personaPorId(db, personaId);
  if (!persona) return 'nada';
  // Lo que escribió después de la última respuesta. Si no hay nada, nadie espera. Mientras el equipo la tuvo,
  // Camila no contestaba: lo suyo de ese rato son avisos que salen solos («Ana se registró en tu equipo»), no
  // una respuesta, y no tapan la pregunta.
  const { results: suyos } = await db
    .prepare(
      `SELECT id, texto, canal, herramienta, creado_en > datetime('now', '-23 hours') AS reciente
         FROM camila_mensajes
        WHERE persona_id = ?1 AND autor = 'persona' AND COALESCE(herramienta, '') <> ?2
          AND rowid > COALESCE((SELECT MAX(rowid) FROM camila_mensajes WHERE persona_id = ?1
                          AND (autor = 'equipo' OR (autor = 'camila' AND creado_en <= datetime(?3, '-12 hours')))), 0)
        ORDER BY rowid DESC LIMIT 20`,
    )
    .bind(personaId, SIN_RESPUESTA, hasta)
    .all<{
      id: string;
      texto: string;
      canal: Canal;
      herramienta: string | null;
      reciente: number;
    }>();
  suyos.reverse();
  const ultimo = suyos.at(-1);
  if (!ultimo || suyos.every((x) => noPideNada(x.texto) && !SOLO_NUMERO.test(x.texto.trim())))
    return 'nada';

  const canales = canalesParaElModelo(persona);
  const canal = ultimo.canal;
  const puede =
    (canal === 'whatsapp' || canal === 'app' || canal === 'web') &&
    // Un archivo que nadie ha visto no se contesta a ciegas, aunque además haya escrito.
    !suyos.some((x) => SOLO_ARCHIVO.test(x.texto.trim()) || SOLO_NUMERO.test(x.texto.trim())) &&
    suyos.every((x) => mensajePermitido(canales, x)) &&
    (canal !== 'whatsapp' ||
      (Number(ultimo.reciente) === 1 && (await sigueSiendoSuCelular(db, persona))));
  const texto = suyos
    .map((x) => x.texto)
    .join('\n')
    .slice(-2000);
  let laTomaron = false;
  if (puede) {
    const res = await recibirMensaje(env, db, persona, canal, texto, {
      retomar: { mensajeId: ultimo.id },
      // Si el equipo la tomó otra vez mientras Camila pensaba, contesta el equipo: ella no manda nada.
      antesDeContestar: async () => {
        const ahora = await personaPorId(db, personaId);
        laTomaron = Boolean(ahora?.humano_hasta);
        if (laTomaron) throw new Error('la tomó el equipo');
      },
      ...(canal === 'app' && ultimo.herramienta ? { avisoIa: ultimo.herramienta } : {}),
    }).catch((e: unknown) => {
      if (!laTomaron) console.error('camila tras el equipo: no pudo contestar', personaId, e);
      return null;
    });
    if (laTomaron) return 'nada';
    if (res?.respuesta && res.salida?.enviado !== false) return 'contestado';
  }
  // Nadie más lo tiene: queda con el equipo (si ya hay un caso abierto, sigue ese).
  await abrirCaso(
    {
      env,
      db,
      persona,
      idioma: persona.idioma === 'en' ? 'en' : 'es',
      ajustes: await leerAjustes(db),
      pregunta: texto,
    },
    texto,
    'ayuda',
  );
  return 'al_equipo';
}
