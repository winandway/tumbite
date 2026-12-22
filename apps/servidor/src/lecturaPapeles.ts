import type { Env } from './env';
import {
  CONFIANZA_VERDE,
  comprobarFoto,
  leerPlacaDeVehiculo,
  permisoIaVigente,
} from './verificacionIa';
import { graciaDe } from './plazoPapeles';
import type { FotoAuto } from './kycAutoRegla';

/**
 * C-LECTURA-PAPELES (16 dic 2026, decisión de Gerencia dentro de la orden permanente de Richard: «el
 * robot aprueba lo claro, pide de nuevo la foto mala y nunca rechaza») — todos los países.
 *
 * Lo que el conductor sube por «Tus papeles» (la licencia y el seguro) no pasaba por la lectura
 * automática: solo se leía lo del asistente de fotos. Y el título del vehículo solo se leía para la
 * placa. Por eso el robot no podía decidirlos y se quedaban en «Por revisar» esperando a una persona
 * (Gustavo Torres, catorce horas con su licencia de moto).
 *
 * Ahora la vuelta del robot (al subir y cada hora; nunca por minuto) lee, de los conductores que ya
 * está mirando, los papeles pendientes que nadie leyó:
 *  - la licencia y el seguro subidos por «Tus papeles», con la MISMA lectura del asistente (su fecha de
 *    vencimiento, si se lee, y su confianza), solo si el asistente no los leyó ya;
 *  - el título (registro) del vehículo: la placa, si se lee, y el DUEÑO que dice el documento.
 * Mismo modelo barato y mismo tope de gasto diario de siempre; si el tope se llena, se para hasta la
 * vuelta siguiente sin anotar nada. Una sola lectura por papel: queda guardada en `lecturas_papeles`.
 * Nunca a quien eligió «revisión solo por una persona», ni al de iPhone que todavía no dio su «sí».
 */

/** Cuántos papeles lee, como mucho, una vuelta del robot (la vuelta no se alarga sin límite). */
export const LECTURAS_PAPELES_POR_VUELTA = 10;

export type TipoPapelLeido = 'licencia' | 'seguro' | 'registro';

export type LecturaPapel = {
  docId: string;
  tipo: TipoPapelLeido;
  color: string;
  clase: string;
  confianza: number | null;
  legible: boolean | null;
  vence: string | null;
  numero: string | null;
  nombre: string | null;
  /** Solo en el título: el dueño leído y si es el mismo conductor. */
  titular: string;
  coincide: TitularCoincide;
  /** C-SEGURO-NO-CERTIFICADO: en la casilla del seguro subió su certificado médico vial. */
  certificadoMedico?: boolean;
  /** C-SEGURO-NO-CERTIFICADO: la lectura ya trae esa marca (sí o no): es de después del arreglo. */
  conMarcaCertificado?: boolean;
};

export type TitularCoincide = 'si' | 'no' | 'sin_titular';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const palabras = (s: string) =>
  sinAcentos(s)
    .split(/[^A-Z]+/)
    .filter((p) => p.length >= 3);

/**
 * ¿El dueño que dice el título es el mismo conductor? Pura (lleva su prueba). Coincide si TODAS las
 * palabras del dueño (de tres letras o más: «DE», «LA» no cuentan) están en su nombre de la cuenta o
 * en el leído de su cédula, y son por lo menos dos (un nombre y un apellido). El orden no importa
 * («GUILLEN JONAS» es «Jonas Guillén»). Ante la duda, NO coincide: lo mira una persona.
 */
export function titularCoincide(titular: string, nombres: readonly string[]): TitularCoincide {
  const t = palabras(titular);
  if (!t.length) return 'sin_titular';
  const suyas = new Set(nombres.flatMap(palabras));
  return t.length >= 2 && t.every((p) => suyas.has(p)) ? 'si' : 'no';
}

/**
 * C-SEGURO-NO-CERTIFICADO: una lectura que NO es un seguro leído antes de la marca del certificado
 * médico (el texto guardado no trae `certificadoMedico`). Esas se leen otra vez, una sola vez: la
 * nueva sí trae la marca. Solo se reescribe esa; cualquier otra lectura queda como estaba.
 */
const SIN_MARCA_VIEJA = `NOT (l.tipo = 'seguro' AND instr(l.json, '"certificadoMedico"') = 0)`;

type PorLeer = {
  id: string;
  conductor: string;
  tipo: TipoPapelLeido;
  clave: string;
  /** C-LECTOR-PAPELES: la placa escrita del vehículo (solo en sus papeles). */
  placa?: string | null;
};

/**
 * Los papeles pendientes de estos conductores que nadie leyó. UNA consulta para toda la vuelta, sobre
 * los conductores que el robot ya está mirando (como mucho 30).
 */
export async function papelesPorLeer(
  db: D1Database,
  ids: readonly string[],
  limite = LECTURAS_PAPELES_POR_VUELTA,
): Promise<PorLeer[]> {
  if (!ids.length) return [];
  const en = ids.map(() => '?').join(',');
  // C-SEGURO-NO-CERTIFICADO: un seguro leído antes de la marca del certificado médico se lee otra vez.
  const yaLeida = (col: string) =>
    `NOT EXISTS (SELECT 1 FROM lecturas_papeles l WHERE l.doc_id = ${col} AND ${SIN_MARCA_VIEJA})`;
  const delAsistente = (paso: string, conductor: string, archivo: string) =>
    `NOT EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = ${conductor}
        AND f.clave=${archivo} AND f.paso = '${paso}' AND f.estado = 'vigente' AND f.ia_color != 'sin_ia')`;
  const { results } = await db
    .prepare(
      `SELECT d.id, d.conductor_id AS conductor, 'licencia' AS tipo, d.clave, NULL AS placa
         FROM conductor_documentos d
        WHERE d.conductor_id IN (${en}) AND d.estado = 'pendiente'
          AND d.tipo IN ('licencia_moto', 'licencia_conducir')
          AND ${yaLeida('d.id')} AND ${delAsistente('licencia_frente', 'd.conductor_id', 'd.clave')}
       UNION ALL
       SELECT vd.id, v.conductor_id AS conductor, vd.tipo, vd.clave, v.placa
         FROM vehiculo_documentos vd JOIN vehiculos v ON v.id = vd.vehiculo_id
        WHERE v.conductor_id IN (${en}) AND vd.estado = 'pendiente' AND vd.tipo IN ('seguro', 'registro')
          AND ${yaLeida('vd.id')}
          AND (vd.tipo = 'registro' OR ${delAsistente('seguro', 'v.conductor_id', 'vd.clave')})
       LIMIT ?`,
    )
    .bind(...ids, ...ids, limite)
    .all<PorLeer>();
  return results;
}

/** Guarda la lectura de un papel (exportada para su prueba). */
export const guardar = (
  db: D1Database,
  p: PorLeer,
  l: {
    color: string;
    clase: string;
    confianza: number | null;
    legible: boolean | null;
    json: unknown;
    titular?: string;
    motivo?: string;
  },
) =>
  db
    .prepare(
      `INSERT INTO lecturas_papeles (doc_id, conductor_id, tipo, color, clase, confianza, legible, json, titular, motivo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(doc_id) DO UPDATE SET color = excluded.color, clase = excluded.clase,
         confianza = excluded.confianza, legible = excluded.legible, json = excluded.json,
         titular = excluded.titular, motivo = excluded.motivo
       WHERE NOT (${SIN_MARCA_VIEJA.replaceAll('l.', 'lecturas_papeles.')})`,
    )
    .bind(
      p.id,
      p.conductor,
      p.tipo,
      l.color,
      l.clase,
      l.confianza,
      l.legible == null ? null : l.legible ? 1 : 0,
      JSON.stringify(l.json ?? {}),
      l.titular ?? '',
      l.motivo ?? '',
    )
    .run();

/** Los nombres con los que se compara el dueño del título: el de su cuenta y el leído de su cédula. */
async function nombresDe(db: D1Database, id: string): Promise<string[]> {
  const f = await db
    .prepare(
      `SELECT u.nombre AS cuenta, COALESCE(d.nombre, '') AS cedula
         FROM usuarios u LEFT JOIN datos_documento d ON d.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(id)
    .first<{ cuenta: string; cedula: string }>();
  return f ? [f.cuenta, f.cedula] : [];
}

/**
 * Lee los papeles pendientes de estos conductores (como mucho `LECTURAS_PAPELES_POR_VUELTA`).
 * Devuelve cuántos leyó y si el tope del día lo cortó. Nunca lanza: un papel que falla queda para una
 * persona y la vuelta sigue.
 */
export async function leerPapelesPendientes(
  env: Env,
  db: D1Database,
  ids: readonly string[],
): Promise<{ leidos: number; tope: boolean }> {
  const res = { leidos: 0, tope: false };
  if (!env.BUCKET) return res;
  const lista = await papelesPorLeer(db, ids);
  const permiso = new Map<string, boolean>();
  for (const p of lista) {
    try {
      if (!permiso.has(p.conductor))
        permiso.set(p.conductor, await permisoIaVigente(db, p.conductor));
      // Sin permiso (eligió revisión solo por una persona, o el iPhone espera su «sí»): no se lee ni
      // se anota; si mañana da su «sí», se lee entonces.
      if (!permiso.get(p.conductor)) continue;
      const obj = await env.BUCKET.get(p.clave);
      if (!obj) {
        await guardar(db, p, {
          color: 'sin_ia',
          clase: '',
          confianza: null,
          legible: null,
          json: {},
          motivo: 'sin_archivo',
        });
        continue;
      }
      const mime = obj.httpMetadata?.contentType ?? 'image/jpeg';
      if (!mime.startsWith('image/')) {
        // Un PDF no pasa por la lectura de fotos: lo mira una persona.
        await guardar(db, p, {
          color: 'sin_ia',
          clase: '',
          confianza: null,
          legible: null,
          json: {},
          motivo: 'pdf',
        });
        continue;
      }
      const imagen = { bytes: new Uint8Array(await obj.arrayBuffer()), mime };
      if (p.tipo === 'registro') {
        const l = await leerPlacaDeVehiculo(env, db, p.conductor, imagen, p.placa);
        if (!l) {
          await guardar(db, p, {
            color: 'sin_ia',
            clase: '',
            confianza: null,
            legible: null,
            json: {},
            motivo: 'fallo',
          });
          continue;
        }
        const coincide = titularCoincide(l.titular, await nombresDe(db, p.conductor));
        const verde = l.clase === 'registro' && l.legible && l.confianza >= CONFIANZA_VERDE;
        await guardar(db, p, {
          color: verde ? 'verde' : l.legible ? 'amarillo' : 'rojo',
          clase: l.clase,
          confianza: l.confianza,
          legible: l.legible,
          json: { placa: l.placa, coincide },
          titular: l.titular,
        });
        // La placa leída queda también donde la cruza el panel (C-PLACA-CRUZADA).
        if (l.placa)
          await db
            .prepare(
              `UPDATE vehiculo_documentos SET placa_leida = ?, placa_clase = ?, placa_confianza = ?
                WHERE id = ? AND placa_leida = ''`,
            )
            .bind(l.placa, l.clase, l.confianza, p.id)
            .run();
        res.leidos += 1;
        continue;
      }
      const g = await graciaDe(db, p.conductor);
      const ia = await comprobarFoto(env, db, {
        paso: p.tipo === 'licencia' ? 'licencia_frente' : 'seguro',
        pais: g.pais,
        ingles: false,
        imagen,
        intentos: 0,
      });
      if (ia.motivo === 'tope_dia') {
        // El tope de gasto del día se llenó: nada se anota y se lee en otra vuelta.
        res.tope = true;
        break;
      }
      await guardar(db, p, {
        color: ia.color,
        clase: ia.clase,
        confianza: ia.confianza,
        legible: ia.lectura ? ia.lectura.legible : null,
        json: ia.lectura ?? {},
        motivo: ia.motivo,
      });
      if (ia.lectura) res.leidos += 1;
    } catch (e) {
      console.error('lectura de papeles: no se pudo leer', p.id, String(e));
    }
  }
  return res;
}

type FilaLectura = {
  doc_id: string;
  tipo: string;
  color: string;
  clase: string;
  confianza: number | null;
  legible: number | null;
  json: string;
  titular: string;
};

/** Las lecturas guardadas de los papeles de un conductor, por id de papel (para su ficha). */
export async function lecturasDePapeles(
  db: D1Database,
  conductorId: string,
): Promise<Map<string, LecturaPapel>> {
  const { results } = await db
    .prepare(
      `SELECT doc_id, tipo, color, clase, confianza, legible, json, titular
         FROM lecturas_papeles WHERE conductor_id = ?`,
    )
    .bind(conductorId)
    .all<FilaLectura>();
  const salida = new Map<string, LecturaPapel>();
  for (const r of results) {
    let j: Record<string, unknown> = {};
    try {
      const x: unknown = JSON.parse(r.json || '{}');
      if (x && typeof x === 'object') j = x as Record<string, unknown>;
    } catch {
      // Una lectura ilegible cuenta como sin lectura: la mira una persona.
      j = {};
    }
    const texto = (k: 'vence' | 'numero' | 'nombre' | 'coincide') => {
      // eslint-disable-next-line security/detect-object-injection -- k es una unión cerrada de claves fijas
      const v = j[k];
      return typeof v === 'string' && v ? v : null;
    };
    const coincide = texto('coincide');
    salida.set(r.doc_id, {
      docId: r.doc_id,
      tipo: r.tipo as TipoPapelLeido,
      color: r.color,
      clase: r.clase,
      confianza: r.confianza,
      legible: r.legible == null ? null : Number(r.legible) === 1,
      vence: texto('vence'),
      numero: texto('numero'),
      nombre: texto('nombre'),
      titular: r.titular,
      coincide: coincide === 'si' || coincide === 'no' ? coincide : 'sin_titular',
      certificadoMedico: j.certificadoMedico === true,
      conMarcaCertificado: typeof j.certificadoMedico === 'boolean',
    });
  }
  return salida;
}

/**
 * La lectura de un papel como la mira la regla del robot (una sola «foto»). `esperada` es la clase que
 * pide ese papel (la licencia, el seguro, el registro): si la IA vio otra cosa, es «otro documento».
 */
export function fotoAutoDePapel(l: LecturaPapel, paso: string, esperada: string): FotoAuto {
  return {
    paso,
    color: l.color,
    confianza: l.confianza,
    legible: l.legible,
    // Las lecturas antiguas de Tus papeles nombraban el frente simplemente «licencia».
    otraClase:
      Boolean(l.clase) &&
      l.clase !== esperada &&
      !(paso === 'licencia_frente' && l.clase === 'licencia'),
    opcional: false,
    certificadoMedico: l.certificadoMedico === true,
    conMarcaCertificado: l.conMarcaCertificado === true,
  };
}
