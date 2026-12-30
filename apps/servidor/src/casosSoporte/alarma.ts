import type { Env } from '../env';
import { correosEquipo } from '../avisosEquipo';
import { enviarCorreo } from '../correo';
import { EN_ROJO, HORAS_ALARMA } from './casos';
import { LOTE_CODIGOS, asignarCodigosPendientes } from './codigos';
import { numeroDeCaso } from './publico';

/**
 * C-CASOS-SOPORTE-ALARMA (25 dic 2026, Richard: «ya no aguanto más estar perdiendo el hilo») — todos
 * los países. Un caso que nos toca y pasó su plazo (C-CASOS-SOPORTE-GRUPOS) avisa al equipo (un correo
 * con la lista) y sale en rojo en el panel; el que espera a la gerencia no. Se avisa una vez por caso cada 24 horas mientras siga quieto; cualquier
 * paso apaga su marca. La misma pasada les da código a las gerencias que todavía no tienen.
 */
export const LOTE_ALARMA = 25;
/** Lo más que escribe una pasada: los códigos pendientes (tres filas cada uno) y las marcas. */
export const ESCRITURAS_ALARMA = LOTE_CODIGOS * 3 + LOTE_ALARMA;

type Quieto = {
  id: string;
  numero: number;
  codigo: string;
  ciudad: string;
  estado: string;
  resumen: string;
  lleva: string;
  horas: number;
};

export async function casosQuietos(db: D1Database, max = LOTE_ALARMA) {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.numero, p.codigo, COALESCE(z.nombre, '') AS ciudad, c.estado, c.resumen, c.lleva,
              CAST((julianday('now') - julianday(c.movido_en)) * 24 AS INTEGER) AS horas
         FROM casos_soporte c INDEXED BY casos_soporte_abiertos
         JOIN soporte_personas p ON p.id = c.persona_id LEFT JOIN zonas z ON z.id = c.zona_id
        WHERE c.estado IN ('recibido', 'en_proceso') AND ${EN_ROJO}
          AND (c.alarma_en IS NULL OR c.alarma_en < datetime('now', '-${HORAS_ALARMA} hours'))
        ORDER BY c.movido_en LIMIT ?`,
    )
    .bind(max)
    .all<Quieto>();
  return results;
}

const ESTADO: Record<string, string> = {
  recibido: 'recibido',
  en_proceso: 'en proceso',
};

export async function pasadaDeCasos(env: Env, db: D1Database) {
  const codigos = await asignarCodigosPendientes(db);
  return { ...codigos, ...(await avisarCasosEnRojo(env, db)) };
}

/** En cada vuelta del reloj: con plazos de 15 minutos no puede esperar a la hora siguiente. */
export async function avisarCasosEnRojo(env: Env, db: D1Database) {
  const quietos = await casosQuietos(db);
  if (!quietos.length) return { quietos: 0, avisados: 0 };
  // La marca va primero: si el correo falla, el caso igual sale en rojo en el panel y no se repite
  // el aviso en cada vuelta.
  await db.batch(
    quietos.map((q) =>
      db.prepare("UPDATE casos_soporte SET alarma_en = datetime('now') WHERE id = ?").bind(q.id),
    ),
  );
  const lineas = quietos.map(
    (q) =>
      `${numeroDeCaso(q.numero)} · ${q.codigo} · ${q.ciudad} · ${ESTADO[q.estado] ?? q.estado} · ${q.horas} h sin moverse · lo lleva ${q.lleva || 'nadie'}\n${q.resumen}`,
  );
  const destinos = await correosEquipo(env, 'sistema');
  await Promise.all(
    destinos.map((para) =>
      enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: `Casos de gerencias que esperan por nosotros: ${quietos.length}`,
        texto: [
          'Estos casos nos tocan a nosotros y ya pasaron su plazo:',
          ...lineas,
          'Están en el panel, en Casos, marcados en rojo.',
        ].join('\n\n'),
        idioma: 'es',
        prioridad: 'normal',
        tipo: 'caso_soporte_equipo',
        historial: false,
      }).catch((e: unknown) => console.error('casos de soporte: alarma', String(e))),
    ),
  );
  return { quietos: quietos.length, avisados: destinos.length };
}
