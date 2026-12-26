import { type SolucionAprendida, solucionesParecidas } from './aprendizaje';
import { personaPorCodigo } from './codigos';
import { type Alcance, buscarAfectados, nombresPosibles, sinAcentosSql } from './consultas';
import {
  type CasoPublico,
  TIPOS_CASO,
  type TipoCaso,
  casoPublicoPorNumero,
  casosDeAfectado,
  casosDePersona,
  leerNumeroDeCaso,
} from './publico';

/**
 * C-CASOS-SOPORTE-BUSCADOR (25 dic 2026, Richard) — todos los países. El buscador de casos con cinco
 * puertas, de la exacta a la amplia. Se detiene en la primera que encuentra algo:
 *   1. el número de caso;
 *   2. el código de la persona (sus abiertos y sus últimos cerrados);
 *   3. el afectado, por nombre, celular o últimos números de la cédula;
 *   4. la etiqueta de tipo;
 *   5. el parecido del texto con las soluciones aprendidas (las tres más cercanas).
 * Devuelve los resúmenes de una línea; la bitácora se abre después, solo la del caso que sirve.
 * Solo capa pública, y solo lo que quien pregunta puede ver.
 */
export type AlcanceCasos = {
  /** Las ciudades cuyos casos puede ver; 'todas' es el equipo. */
  zonas: string[] | 'todas';
  /** Si viene, solo los casos que pidió esa persona (Gerente de Operaciones y Fleet Partner). */
  soloPersonaId?: string;
  pais: string;
  /** Para buscar afectados: las ciudades o la flota de quien pregunta. */
  afectados: Alcance;
};

export type Puerta = 'numero' | 'persona' | 'afectado' | 'tipo' | 'parecido' | 'nada';
export type Hallazgo = {
  puerta: Puerta;
  casos: CasoPublico[];
  soluciones: (SolucionAprendida & { puntos: number })[];
};

const visible = (c: CasoPublico, a: AlcanceCasos) =>
  (a.zonas === 'todas' || a.zonas.includes(c.zona_id)) &&
  (!a.soloPersonaId || c.persona_id === a.soloPersonaId);

const TIPO_POR_PALABRA: [RegExp, TipoCaso][] = [
  [/\brecarg|top.?up/, 'recarga'],
  [/\bretir|withdraw|payout/, 'retiro'],
  [/\bverific|kyc|document/, 'verificacion'],
  [/\bacceso|access|login|entrar/, 'acceso'],
  [/\bviaje|trip|ride|carrera/, 'viaje'],
];

/** «recargas», «tipo retiro», «#verificacion» → la etiqueta. Solo si la consulta es eso y nada más. */
export function tipoDeLaConsulta(texto: string): TipoCaso | null {
  const t = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(tipo|etiqueta|casos? de|#)\s*/, '')
    .trim();
  if (t.split(/\s+/).length > 2) return null;
  if ((TIPOS_CASO as readonly string[]).includes(t)) return t as TipoCaso;
  return TIPO_POR_PALABRA.find(([r]) => r.test(t))?.[1] ?? null;
}

async function porTipo(db: D1Database, tipo: TipoCaso, a: AlcanceCasos) {
  const zonas = a.zonas === 'todas' ? null : JSON.stringify(a.zonas);
  const { results } = await db
    .prepare(
      `SELECT c.id, c.numero, p.codigo, c.persona_id, c.zona_id, COALESCE(z.nombre, '') AS ciudad, c.pais,
              c.afectado_tipo, c.afectado_id, c.afectado_nombre, c.tipo, c.urgencia, c.estado, c.resumen,
              c.hilo, c.creado_en, c.movido_en, c.cerrado_en
         FROM casos_soporte c INDEXED BY casos_soporte_tipo
         JOIN soporte_personas p ON p.id = c.persona_id LEFT JOIN zonas z ON z.id = c.zona_id
        WHERE c.tipo = ?1 AND (?2 IS NULL OR c.zona_id IN (SELECT value FROM json_each(?2)))
          AND (?3 IS NULL OR c.persona_id = ?3)
        ORDER BY (c.estado = 'resuelto'), c.movido_en DESC LIMIT 15`,
    )
    .bind(tipo, zonas, a.soloPersonaId ?? null)
    .all<CasoPublico>();
  return results;
}

async function porNombreAnotado(db: D1Database, nombre: string, a: AlcanceCasos) {
  const zonas = a.zonas === 'todas' ? null : JSON.stringify(a.zonas);
  const { results } = await db
    .prepare(
      `SELECT c.id, c.numero, p.codigo, c.persona_id, c.zona_id, COALESCE(z.nombre, '') AS ciudad, c.pais,
              c.afectado_tipo, c.afectado_id, c.afectado_nombre, c.tipo, c.urgencia, c.estado, c.resumen,
              c.hilo, c.creado_en, c.movido_en, c.cerrado_en
         FROM casos_soporte c JOIN soporte_personas p ON p.id = c.persona_id
         LEFT JOIN zonas z ON z.id = c.zona_id
        WHERE c.afectado_nombre <> '' AND instr(${sinAcentosSql('c.afectado_nombre')}, ?1) > 0
          AND (?2 IS NULL OR c.zona_id IN (SELECT value FROM json_each(?2)))
          AND (?3 IS NULL OR c.persona_id = ?3)
        ORDER BY (c.estado = 'resuelto'), c.movido_en DESC LIMIT 15`,
    )
    .bind(nombre, zonas, a.soloPersonaId ?? null)
    .all<CasoPublico>();
  return results;
}

/** El nombre anotado en el caso (cuando la cuenta no se encontró): se prueba cada nombre posible. */
async function porNombreEnElCaso(db: D1Database, texto: string, a: AlcanceCasos) {
  for (const nombre of nombresPosibles(texto)) {
    if (nombre.length < 4) continue;
    const casos = await porNombreAnotado(db, nombre, a);
    if (casos.length) return casos;
  }
  return [];
}

export async function buscarCasos(
  db: D1Database,
  consulta: string,
  a: AlcanceCasos,
): Promise<Hallazgo> {
  const texto = consulta.replace(/\s+/g, ' ').trim().slice(0, 300);
  const nada: Hallazgo = { puerta: 'nada', casos: [], soluciones: [] };
  if (!texto) return nada;
  // 1. El número de caso.
  const numero = /^\d{1,7}$/.test(texto) ? Number(texto) : leerNumeroDeCaso(texto);
  if (numero) {
    const caso = await casoPublicoPorNumero(db, numero);
    if (caso && visible(caso, a)) return { puerta: 'numero', casos: [caso], soluciones: [] };
  }
  // 2. El código de la persona.
  const codigo = /\b([A-Za-z]{3}-\d{1,6})\b/.exec(texto)?.[1];
  if (codigo) {
    const persona = await personaPorCodigo(db, codigo);
    if (persona) {
      const casos = (await casosDePersona(db, persona.id)).filter((c) => visible(c, a));
      if (casos.length) return { puerta: 'persona', casos, soluciones: [] };
    }
  }
  // 3. El afectado: por la cuenta (nombre, celular o final de la cédula) y por el nombre anotado.
  const cuentas = await buscarAfectados(db, texto, a.afectados);
  const deCuentas: CasoPublico[] = [];
  for (const c of cuentas)
    deCuentas.push(...(await casosDeAfectado(db, c.id)).filter((x) => visible(x, a)));
  const porNombre = deCuentas.length ? [] : await porNombreEnElCaso(db, texto, a);
  const delAfectado = [...new Map([...deCuentas, ...porNombre].map((c) => [c.id, c])).values()];
  if (delAfectado.length)
    return { puerta: 'afectado', casos: delAfectado.slice(0, 15), soluciones: [] };
  // 4. La etiqueta de tipo.
  const tipo = tipoDeLaConsulta(texto);
  if (tipo) {
    const casos = await porTipo(db, tipo, a);
    if (casos.length) return { puerta: 'tipo', casos, soluciones: [] };
  }
  // 5. Lo aprendido que más se parece.
  const soluciones = await solucionesParecidas(db, texto, a.pais, 3);
  return soluciones.length ? { puerta: 'parecido', casos: [], soluciones } : nada;
}
