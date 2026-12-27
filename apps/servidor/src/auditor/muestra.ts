import type { AsuntoSeco } from './enSeco';
import { GRUPOS } from './numeros';
import { normal } from './temas';
import { VOCABULARIO } from './vocabulario';

/**
 * C-CAMILA-AUDITOR: la muestra que el equipo revisa a mano, fuera del repositorio. Sale al azar con semilla
 * fija y repartida entre los tres grupos; el texto se escribe ya tapado.
 */
/** Un azar que se repite igual con la misma semilla. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export type Muestra = {
  elegidos: AsuntoSeco[];
  /** Cuántos tocaban y cuántos salieron de cada grupo. */
  reparto: { grupo: string; tocaban: number; salieron: number }[];
};

/**
 * Veinte son siete, siete y seis. Si a un grupo le faltan, se completa con los otros. También se puede pedir
 * cuántos de cada grupo: entonces salen esos y no se completa con nada.
 */
export function elegirMuestra(
  asuntos: readonly AsuntoSeco[],
  cuantos: number | ReadonlyMap<string, number>,
  semilla: number,
): Muestra {
  const siguiente = azar(semilla);
  const barajado = [...asuntos]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((a) => ({ a, turno: siguiente() }))
    .sort((x, y) => x.turno - y.turno)
    .map((x) => x.a);
  const tocan = GRUPOS.map((grupo, i) => ({
    grupo,
    tocaban:
      typeof cuantos === 'number'
        ? Math.floor(cuantos / GRUPOS.length) + (i < cuantos % GRUPOS.length ? 1 : 0)
        : (cuantos.get(grupo) ?? 0),
  }));
  const elegidos = tocan.flatMap(({ grupo, tocaban }) =>
    barajado.filter((a) => a.grupo === grupo).slice(0, tocaban),
  );
  if (typeof cuantos === 'number') {
    const ya = new Set(elegidos);
    elegidos.push(...barajado.filter((a) => !ya.has(a)).slice(0, cuantos - elegidos.length));
  }
  return {
    elegidos,
    reparto: tocan.map((t) => ({
      ...t,
      salieron: elegidos.filter((a) => a.grupo === t.grupo).length,
    })),
  };
}

const TAPADO = '[tapado]';
/** Lo que va dentro de un apellido compuesto: taparlo en todos los textos no protege a nadie. */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y']);

/** Los nombres y apellidos, palabra por palabra, sin mayúsculas ni acentos. */
const nombresDe = (escritos: readonly string[]): ReadonlySet<string> =>
  new Set(
    escritos
      .flatMap((x) => normal(x).split(/[^\p{L}]+/u))
      .filter((p) => p.length > 1 && !PARTICULAS.has(p)),
  );

/** Un enlace, un correo, una fila de números o una palabra. */
const PIEZA = /(?:https?:\/\/|www\.)\S+|\S+@\S+|\p{N}[\p{N} .()-]*|[\p{L}\p{M}\p{N}]+/giu;

/**
 * Por defecto TAPA. Una palabra se deja solo si está en la lista cerrada de vocabulario corriente y no es
 * nombre ni apellido de ninguna cuenta de los mensajes leídos (`nombres`). Mayúsculas, minúsculas y acentos
 * dan igual. Un número de tres cifras o más se tapa siempre.
 */
export const tapar = (texto: string, nombres: readonly string[] = []): string =>
  taparCon(nombresDe(nombres), texto);
const taparCon = (nombres: ReadonlySet<string>, texto: string): string =>
  texto
    .replace(PIEZA, (x) => {
      if (/^(?:https?:\/\/|www\.)/i.test(x)) return '[enlace]';
      if (x.includes('@')) return '[correo]';
      const cifras = x.match(/\p{N}/gu)?.length ?? 0;
      if (cifras && /\p{L}/u.test(x)) return '[código]';
      if (cifras) return cifras >= 3 ? `[número]${x.endsWith(' ') ? ' ' : ''}` : x;
      const palabra = normal(x);
      return VOCABULARIO.has(palabra) && !nombres.has(palabra) ? x : TAPADO;
    })
    .replace(/\[tapado\](?: \[tapado\])+/g, TAPADO);

const POR_CONSULTA = 200;
/** Los nombres de todas las fichas con mensajes leídos y de sus cuentas, y lo que dice su correo. */
async function nombresLeidos(db: D1Database, leidas: readonly string[]) {
  const escritos: string[] = [];
  for (let i = 0; i < leidas.length; i += POR_CONSULTA) {
    const { results } = await db
      .prepare(
        `SELECT p.nombre, p.correo, u.nombre AS cuenta, u.correo AS correo_cuenta
           FROM camila_personas p LEFT JOIN usuarios u ON u.id = p.usuario_id
          WHERE p.id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(leidas.slice(i, i + POR_CONSULTA)))
      .all<Record<'nombre' | 'correo' | 'cuenta' | 'correo_cuenta', string | null>>();
    for (const f of results)
      escritos.push(
        f.nombre ?? '',
        f.cuenta ?? '',
        ...[f.correo, f.correo_cuenta].map((c) => (c ?? '').split('@')[0] ?? ''),
      );
  }
  return nombresDe(escritos);
}

/** Lo que se escribe de cada asunto: sin identificadores, con su número para buscarlo en el detalle. */
export async function escribirMuestra(
  db: D1Database,
  { elegidos, reparto }: Muestra,
  { semilla, leidas }: { semilla: number; leidas: readonly string[] },
): Promise<string> {
  const nombres = await nombresLeidos(db, leidas);
  const partes = [
    '# Muestra para revisar a mano',
    '',
    `Semilla ${semilla}. ${reparto.map((r) => `${r.grupo}: tocaban ${r.tocaban}, salieron ${r.salieron}`).join('. ')}.`,
    '',
    'Los textos salen tapados: solo se deja el vocabulario corriente. Igual, este archivo no se reparte.',
  ];
  for (const [i, a] of elegidos.entries()) {
    const { results } = await db
      .prepare(
        `SELECT autor, texto, creado_en FROM camila_mensajes
          WHERE persona_id = ?1 AND creado_en >= ?2 AND creado_en <= ?3 ORDER BY creado_en, rowid`,
      )
      .bind(a.persona_id, a.inicio_en, a.fin_en)
      .all<{ autor: string; texto: string; creado_en: string }>();
    partes.push(
      '',
      `## Asunto ${i + 1}`,
      '',
      `- Grupo: ${a.grupo}. Estado: ${a.estado}. Razón: ${a.razon}. Cayó en: ${a.cayo ?? 'ninguna'}.${a.depende ? ` Depende de: ${a.depende}.` : ''}`,
      `- Temas: ${a.temas}. Contestó: ${a.contesto}.`,
      ...a.evidencia.map(
        (e) => `- Evidencia: ${e.tema} ${e.uso} ${e.clase}${e.tipo ? ` (${e.tipo})` : ''} ${e.en}`,
      ),
      '- ¿Está bien medido? ( ) sí ( ) no. Por qué:',
      '',
      ...results.map(
        (m) => `> ${m.creado_en} ${m.autor}: ${taparCon(nombres, m.texto).replace(/\s+/g, ' ')}`,
      ),
    );
  }
  return `${partes.join('\n')}\n`;
}
