import type { Env } from '../env';
import { enviarPorCanal } from './canales';
import { humanoActivo, personaPorId, sentenciaMensaje } from './memoria';

/**
 * C-CAMILA-CIERRE-ROBOT (29 nov 2026, orden de Richard por Gerencia) — todos los países. Como en los
 * centros de soporte grandes, un caso abierto no se queda abierto para siempre:
 * - si la persona no escribe desde hace más de DIAS_AVISO días (desde su último mensaje o, si nunca
 *   escribió después, desde que se abrió el caso), Camila le avisa por su canal: «si no nos escribes,
 *   cerramos tu caso mañana»;
 * - si ya tuvo ese aviso hace más de HORAS_GRACIA horas y lleva más de DIAS_CIERRE días sin escribir,
 *   el caso se cierra (`cerrado_por = 'robot'`) y Camila le dice que lo cerró y que puede volver.
 * Si la persona escribe después del aviso, el aviso vuelve a contar desde cero. Mientras una persona
 * del equipo atiende el hilo, el robot no toca ese caso. De a LOTE_CIERRE casos por hora.
 */
export const DIAS_AVISO = 4;
export const DIAS_CIERRE = 5;
export const HORAS_GRACIA = 24;
export const LOTE_CIERRE = 25;
/** Escrituras de una vuelta como mucho: por caso, el mensaje, su marca y el cierre (más el envío). */
export const PRESUPUESTO_CIERRE_CASOS = LOTE_CIERRE * 5;

export const TEXTO_AVISO = {
  es: (nombre: string) =>
    `Hola${nombre ? `, ${nombre}` : ''}. Seguimos pendientes de tu caso. Si no nos escribes, lo cerramos mañana. Si todavía necesitas ayuda, responde este mensaje y seguimos contigo.`,
  en: (nombre: string) =>
    `Hi${nombre ? ` ${nombre}` : ''}. We are still here for your case. If we do not hear from you, we will close it tomorrow. If you still need help, reply to this message and we will keep going.`,
} as const;
export const TEXTO_CIERRE = {
  es: 'Cerramos tu caso porque no tuvimos noticias tuyas. Si necesitas algo más, escríbenos cuando quieras y te ayudamos.',
  en: 'We closed your case because we did not hear back from you. If you need anything else, write to us anytime and we will help.',
} as const;

type Fila = {
  id: string;
  persona_id: string;
  referencia: string;
  avisado_en: string | null;
};

export type ResultadoCierre = { avisados: number; cerrados: number; revisados: number };

/** Los casos abiertos sin noticias de la persona desde hace DIAS_AVISO días (por su índice). */
const SQL_CASOS = `SELECT k.id, k.persona_id, cc.avisado_en,
    MAX(k.creado_en, COALESCE((SELECT MAX(m.creado_en) FROM camila_mensajes m
      WHERE m.persona_id = k.persona_id AND m.autor = 'persona'), k.creado_en)) AS referencia
  FROM camila_casos k INDEXED BY camila_casos_abiertos
  LEFT JOIN camila_casos_cierre cc ON cc.caso_id = k.id
  WHERE k.estado = 'abierto' AND k.creado_en < datetime('now', '-${DIAS_AVISO} days')
    AND referencia < datetime('now', '-${DIAS_AVISO} days')
  ORDER BY k.creado_en LIMIT ${LOTE_CIERRE}`;

const fecha = (s: string) => new Date(`${s.replace(' ', 'T')}Z`).getTime();

export async function cerrarCasosSinNoticias(
  env: Env,
  db: D1Database,
  ahora = new Date(),
): Promise<ResultadoCierre> {
  const { results } = await db.prepare(SQL_CASOS).all<Fila>();
  const r: ResultadoCierre = { avisados: 0, cerrados: 0, revisados: results.length };
  const t = ahora.getTime();
  for (const f of results) {
    const p = await personaPorId(db, f.persona_id);
    if (!p || humanoActivo(p, ahora)) continue;
    const en = p.idioma === 'en';
    const textoCierre = en ? TEXTO_CIERRE.en : TEXTO_CIERRE.es;
    const avisoVigente = f.avisado_en && fecha(f.avisado_en) >= fecha(f.referencia);
    if (!avisoVigente) {
      const texto = (en ? TEXTO_AVISO.en : TEXTO_AVISO.es)(p.nombre.split(' ')[0] ?? '');
      await db.batch([
        sentenciaMensaje(db, { personaId: p.id, canal: p.canal_ultimo, autor: 'camila', texto }),
        db
          .prepare(
            // CURRENT_TIMESTAMP (la misma hora que datetime('now')): el revisor de motivos de los
            // casos lee las cadenas sueltas de cada «INSERT INTO camila_casos…».
            `INSERT INTO camila_casos_cierre (caso_id, avisado_en) VALUES (?, CURRENT_TIMESTAMP)
             ON CONFLICT(caso_id) DO UPDATE SET avisado_en = excluded.avisado_en`,
          )
          .bind(f.id),
      ]);
      // El aviso queda en el hilo aunque su canal no lo pueda entregar (por ejemplo, fuera de la
      // ventana de WhatsApp): al volver lo ve.
      await enviarPorCanal(env, db, p, p.canal_ultimo, texto, { aviso: true }).catch((e: unknown) =>
        console.error('cierre de casos: el aviso no salió', f.id, e),
      );
      r.avisados++;
      continue;
    }
    const graciaCumplida = t - fecha(String(f.avisado_en)) > HORAS_GRACIA * 3_600_000;
    const sinEscribir = t - fecha(f.referencia) > DIAS_CIERRE * 86_400_000;
    if (!graciaCumplida || !sinEscribir) continue;
    const [cierre] = await db.batch([
      db
        .prepare(
          "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = 'robot' WHERE id = ? AND estado = 'abierto'",
        )
        .bind(f.id),
      db
        .prepare("UPDATE camila_casos_cierre SET cerrado_en = datetime('now') WHERE caso_id = ?")
        .bind(f.id),
    ]);
    if (!cierre?.meta.changes) continue;
    await db
      .batch([
        sentenciaMensaje(db, {
          personaId: p.id,
          canal: p.canal_ultimo,
          autor: 'camila',
          texto: textoCierre,
        }),
      ])
      .catch((e: unknown) => console.error('cierre de casos: el mensaje no se guardó', f.id, e));
    await enviarPorCanal(env, db, p, p.canal_ultimo, textoCierre, { aviso: true }).catch(
      (e: unknown) => console.error('cierre de casos: el cierre no salió', f.id, e),
    );
    r.cerrados++;
  }
  return r;
}
