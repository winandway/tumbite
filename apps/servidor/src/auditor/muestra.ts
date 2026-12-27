import type { AsuntoSeco } from './enSeco';
import { GRUPOS } from './numeros';
import { normal } from './temas';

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

/** Veinte son siete, siete y seis. Si a un grupo le faltan, se completa con los otros. */
export function elegirMuestra(
  asuntos: readonly AsuntoSeco[],
  cuantos: number,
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
    tocaban: Math.floor(cuantos / GRUPOS.length) + (i < cuantos % GRUPOS.length ? 1 : 0),
  }));
  const elegidos = tocan.flatMap(({ grupo, tocaban }) =>
    barajado.filter((a) => a.grupo === grupo).slice(0, tocaban),
  );
  const ya = new Set(elegidos);
  elegidos.push(...barajado.filter((a) => !ya.has(a)).slice(0, cuantos - elegidos.length));
  return {
    elegidos,
    reparto: tocan.map((t) => ({
      ...t,
      salieron: elegidos.filter((a) => a.grupo === t.grupo).length,
    })),
  };
}

/** Palabras con mayúscula que no son de nadie. */
const CONOCIDAS = new Set(
  (
    'divoox driver merchant camila whatsapp google play store android iphone apple sms gps pin ' +
    'hola gracias buenas buenos ok si no ya yo pero por que como cuando'
  ).split(' '),
);
const NOMBRE = '[nombre]';

/**
 * Tapa enlaces, correos, direcciones, placas, códigos, números de cuatro cifras o más y nombres. `suyos`:
 * lo que se sabe de la persona (su nombre, su correo). Tapa de más antes que de menos; aun así, un nombre
 * en minúsculas de un tercero puede quedar.
 */
export function tapar(texto: string, suyos: readonly string[] = []): string {
  const propias = new Set(
    suyos.flatMap((x) =>
      normal(x)
        .split(/[^a-z]+/)
        .filter((p) => p.length >= 3),
    ),
  );
  return (
    texto
      .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[enlace]')
      .replace(/\S+@\S+/g, '[correo]')
      .replace(
        /\b(?:calle|avenida|av|cra|urbanizaci[oó]n|urb|barrio|sector|edificio|residencias?|manzana|street|avenue|road|apartment|apt)\b[^,;\n]{0,60}/gi,
        '[dirección]',
      )
      .replace(
        /\b(?:casa|carrera|torre|apto|piso)\s+n?[°ºo.]*\s*#?\d[^,;\n]{0,40}/gi,
        '[dirección]',
      )
      // Una placa o un código: letras y números juntos, también con guion.
      .replace(/\b[A-Z]{2,3} ?\d{2,3} ?[A-Z]{0,3}\b/g, '[código]')
      .replace(/[\p{L}\d-]{4,}/gu, (x) => (/\d/.test(x) && /\p{L}/u.test(x) ? '[código]' : x))
      .replace(/\+?\d[\d .()-]{2,}\d/g, '[número]')
      .replace(
        /\b(soy|me llamo|mi nombre es|i am|i'm|my name is) \p{L}+ ?\p{L}* ?\p{L}*/giu,
        (_, antes: string) => `${antes} ${NOMBRE}`,
      )
      .replace(/\p{L}+/gu, (x) => (propias.has(normal(x)) ? NOMBRE : x))
      // Una mayúscula a mitad de frase casi siempre es un nombre.
      .replace(/([\p{Ll},] )(\p{Lu}\p{Ll}+)/gu, (todo, antes: string, x: string) =>
        CONOCIDAS.has(normal(x)) ? todo : `${antes}${NOMBRE}`,
      )
      .replace(/\[nombre\](?: \[nombre\])+/g, NOMBRE)
  );
}

/** Lo que se escribe de cada asunto: sin identificadores, con su número para buscarlo en el detalle. */
export async function escribirMuestra(
  db: D1Database,
  { elegidos, reparto }: Muestra,
  semilla: number,
): Promise<string> {
  const partes = [
    '# Muestra para revisar a mano',
    '',
    `Semilla ${semilla}. ${reparto.map((r) => `${r.grupo}: tocaban ${r.tocaban}, salieron ${r.salieron}`).join('. ')}.`,
    '',
    'Los textos salen tapados. Puede quedar un nombre en minúsculas: no se reparte.',
  ];
  for (const [i, a] of elegidos.entries()) {
    const persona = await db
      .prepare(
        `SELECT p.nombre, p.correo, u.nombre AS cuenta, u.correo AS correo_cuenta
           FROM camila_personas p LEFT JOIN usuarios u ON u.id = p.usuario_id WHERE p.id = ?1`,
      )
      .bind(a.persona_id)
      .first<Record<string, string | null>>();
    const { results } = await db
      .prepare(
        `SELECT autor, texto, creado_en FROM camila_mensajes
          WHERE persona_id = ?1 AND creado_en >= ?2 AND creado_en <= ?3 ORDER BY creado_en, rowid`,
      )
      .bind(a.persona_id, a.inicio_en, a.fin_en)
      .all<{ autor: string; texto: string; creado_en: string }>();
    const suyos = Object.values(persona ?? {}).flatMap((x) => (x ? [x] : []));
    partes.push(
      '',
      `## Asunto ${i + 1}`,
      '',
      `- Grupo: ${a.grupo}. Estado: ${a.estado}. Razón: ${a.razon}. Cayó en: ${a.cayo ?? 'ninguna'}.`,
      `- Temas: ${a.temas}. Contestó: ${a.contesto}.`,
      ...a.evidencia.map((e) => `- Evidencia: ${e.tema} ${e.uso} ${e.clase} ${e.en}`),
      '- ¿Está bien medido? ( ) sí ( ) no. Por qué:',
      '',
      ...results.map(
        (m) => `> ${m.creado_en} ${m.autor}: ${tapar(m.texto, suyos).replace(/\s+/g, ' ')}`,
      ),
    );
  }
  return `${partes.join('\n')}\n`;
}
