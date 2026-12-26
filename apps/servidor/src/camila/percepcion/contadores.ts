import type { Env } from '../../env';
import { ESTADOS_BAJADOS } from './escucha';
import { MOTORES_ESCUCHA, TOPE_ESCUCHA_DIARIO_MICRO, motorEncendido } from './transcriptor';

/**
 * C-CAMILA-ESCUCHA — todos los países. Los números de la percepción para el panel de Gerencia: cuántos
 * audios llegaron, cuántos se bajaron, cuántos se transcribieron y por qué falló cada uno de los demás.
 * Salen de `camila_medios` (una fila por audio) y solo se leen: mirar no escribe nada.
 */
export type ResumenEscucha = {
  dias: number;
  /** ¿Hay un motor encendido en este servidor? (apagado: se reciben y se miden, no se transcriben). */
  encendido: boolean;
  motor: string | null;
  topeDiarioMicro: number;
  audios: {
    recibidos: number;
    descargados: number;
    transcritos: number;
    /** Transcritos con algún fragmento dudoso marcado. */
    conDudas: number;
    /** Lo que no se entendió, por causa (estado → cuántos). */
    errores: Record<string, number>;
    segundos: number;
    /** El audio más largo que llegó, en segundos (para afinar el tope de duración). */
    masLargoSegundos: number;
    microdolares: number;
    corregidos: number;
  };
  porDia: { dia: string; recibidos: number; descargados: number; transcritos: number }[];
};

const lista = ESTADOS_BAJADOS.map((e) => `'${e}'`).join(',');

export async function resumenEscucha(env: Env, db: D1Database, dias = 30): Promise<ResumenEscucha> {
  const d = Math.min(Math.max(1, Math.floor(dias)), 90);
  const desde = `-${d} days`;
  const [porEstado, total, porDia] = await Promise.all([
    db
      .prepare(
        `SELECT estado, COUNT(*) AS n FROM camila_medios
          WHERE tipo = 'audio' AND creado_en >= datetime('now', ?) GROUP BY estado`,
      )
      .bind(desde)
      .all<{ estado: string; n: number }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(duracion_ms), 0) AS ms, COALESCE(MAX(duracion_ms), 0) AS mayor,
                COALESCE(SUM(microdolares), 0) AS micro,
                COALESCE(SUM(CASE WHEN estado = 'transcrito' AND dudosos > 0 THEN 1 ELSE 0 END), 0) AS dudas,
                COALESCE(SUM(CASE WHEN correccion IS NOT NULL THEN 1 ELSE 0 END), 0) AS corregidos
           FROM camila_medios WHERE tipo = 'audio' AND creado_en >= datetime('now', ?)`,
      )
      .bind(desde)
      .first<{ ms: number; mayor: number; micro: number; dudas: number; corregidos: number }>(),
    db
      .prepare(
        `SELECT date(creado_en) AS dia, COUNT(*) AS recibidos,
                SUM(CASE WHEN estado IN (${lista}) THEN 1 ELSE 0 END) AS descargados,
                SUM(CASE WHEN estado = 'transcrito' THEN 1 ELSE 0 END) AS transcritos
           FROM camila_medios WHERE tipo = 'audio' AND creado_en >= datetime('now', ?)
          GROUP BY date(creado_en) ORDER BY dia DESC`,
      )
      .bind(desde)
      .all<{ dia: string; recibidos: number; descargados: number; transcritos: number }>(),
  ]);
  const estados = new Map(porEstado.results.map((r) => [r.estado, Number(r.n)]));
  const suma = (cuales: readonly string[]) => cuales.reduce((n, e) => n + (estados.get(e) ?? 0), 0);
  const errores: Record<string, number> = {};
  // eslint-disable-next-line security/detect-object-injection -- el estado sale de nuestra propia tabla
  for (const [estado, n] of estados) if (estado !== 'transcrito') errores[estado] = n;
  const motor = motorEncendido(env);
  return {
    dias: d,
    encendido: Boolean(motor),
    motor: motor?.id ?? null,
    topeDiarioMicro: TOPE_ESCUCHA_DIARIO_MICRO,
    audios: {
      recibidos: suma([...estados.keys()]),
      descargados: suma(ESTADOS_BAJADOS),
      transcritos: estados.get('transcrito') ?? 0,
      conDudas: Number(total?.dudas ?? 0),
      errores,
      segundos: Math.round(Number(total?.ms ?? 0) / 1000),
      masLargoSegundos: Math.round(Number(total?.mayor ?? 0) / 1000),
      microdolares: Number(total?.micro ?? 0),
      corregidos: Number(total?.corregidos ?? 0),
    },
    porDia: porDia.results.map((r) => ({
      dia: r.dia,
      recibidos: Number(r.recibidos),
      descargados: Number(r.descargados),
      transcritos: Number(r.transcritos),
    })),
  };
}

/** La evidencia de cada número: los últimos audios, con lo que pasó en cada uno (sin nombre ni celular). */
export async function ultimosAudios(db: D1Database, estado: string | null, limite = 50) {
  const { results } = await db
    .prepare(
      `SELECT id, estado, detalle, bytes, duracion_ms, idioma, texto, dudosos, correccion, creado_en
         FROM camila_medios
        WHERE tipo = 'audio' AND (?1 IS NULL OR estado = ?1)
        ORDER BY creado_en DESC, rowid DESC LIMIT ?2`,
    )
    .bind(estado, Math.min(Math.max(1, limite), 100))
    .all<{
      id: string;
      estado: string;
      detalle: string | null;
      bytes: number | null;
      duracion_ms: number | null;
      idioma: string | null;
      texto: string | null;
      dudosos: number;
      correccion: string | null;
      creado_en: string;
    }>();
  return results.map((r) => ({
    id: r.id,
    estado: r.estado,
    detalle: r.detalle,
    bytes: r.bytes,
    segundos: r.duracion_ms === null ? null : Math.round(r.duracion_ms / 100) / 10,
    idioma: r.idioma,
    texto: r.texto,
    dudosos: Number(r.dudosos),
    correccion: r.correccion,
    fecha: r.creado_en,
  }));
}

/**
 * Una persona del equipo escuchó el audio y corrige lo que se transcribió mal. Queda junto al original
 * (no lo pisa): de ahí se mide cuánto se equivoca el motor y se aprende de sus errores.
 */
export async function corregirTranscripcion(
  db: D1Database,
  id: string,
  texto: string,
  autorId: string,
) {
  const r = await db
    .prepare(
      `UPDATE camila_medios SET correccion = ?, corregido_por = ?, corregido_en = datetime('now')
        WHERE id = ? AND tipo = 'audio'`,
    )
    .bind(texto, autorId, id)
    .run();
  return (r.meta.changes ?? 0) > 0;
}

/** Los motores permitidos, para que el panel diga cuál está puesto (nunca su llave). */
export const MOTORES_PERMITIDOS = Object.keys(MOTORES_ESCUCHA);
