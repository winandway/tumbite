import { puntoDePartida } from './avance';
import { conQuien, partirRazon, type Quien } from './depende';
import type { Fila } from './escrituras';
import { historiaDe, SIN_PRUEBA } from './lecturas';
import { medir, POR_TANDA } from './medir';
import { desgloses, type FilaContada, type Grupo, grupoDe, tresNumeros } from './numeros';
import { CONDICIONES, type Condicion } from './puerta';
import {
  aSql,
  DIA,
  DIAS_REPASO,
  ESTADOS,
  type Estado,
  type Evidencia,
  esEstado,
  VERSION_REGLAS,
} from './reglas';

/**
 * C-CAMILA-AUDITOR: medir en seco. Los asuntos de los últimos 30 días con las MISMAS funciones de la vuelta
 * de cada hora (`medir`), sin guardar nada. Lo usa `scripts/camila/auditor-en-seco.mjs` con una base que
 * solo sabe leer (`soloLeer.ts`).
 */
const POR_PAGINA = 600;

export type AsuntoSeco = Pick<
  Fila,
  | 'id'
  | 'persona_id'
  | 'canal'
  | 'tema'
  | 'temas'
  | 'razon'
  | 'contesto'
  | 'comprobable'
  | 'inicio_en'
  | 'fin_en'
  | 'respuesta_en'
> & {
  estado: Estado;
  grupo: Grupo;
  /** De quién depende, si no quedó resuelto. */
  depende: Quien | null;
  /** La primera de las seis condiciones que no se cumplió. */
  cayo: Condicion | null;
  evidencia: Evidencia[];
};
export type Seco = {
  reglas: number;
  ahora: string;
  mensajes: number;
  personas: number;
  asuntos: AsuntoSeco[];
  /** Todas las fichas con mensajes leídos: de ahí salen los nombres que la muestra tapa. */
  leidas: string[];
  /** Desde cuándo hay historia de cada fuente. */
  historia: { tema: string; desde: string | null }[];
};

export async function medirEnSeco(
  db: D1Database,
  {
    ahora = Date.now(),
    alAvanzar,
  }: { ahora?: number; alAvanzar?: (van: number, total: number) => void } = {},
): Promise<Seco> {
  const repaso = ahora - DIAS_REPASO * DIA;
  const personas = new Set<string>();
  let limite = await puntoDePartida(db, ahora);
  let mensajes = 0;
  for (;;) {
    const { results } = await db
      .prepare(
        `SELECT rowid AS r, persona_id FROM camila_mensajes
          WHERE rowid > ?1 AND autor = 'persona' AND creado_en >= ?2 ORDER BY rowid LIMIT ?3`,
      )
      .bind(limite, aSql(repaso), POR_PAGINA)
      .all<{ r: number; persona_id: string }>();
    for (const m of results) personas.add(m.persona_id);
    mensajes += results.length;
    limite = Number(results.at(-1)?.r ?? limite);
    if (results.length < POR_PAGINA) break;
  }

  const todas = [...personas];
  const asuntos: AsuntoSeco[] = [];
  let cuantas = 0;
  for (let i = 0; i < todas.length; i += POR_TANDA) {
    // Las cuentas de prueba quedan fuera, con la misma condición de la pantalla.
    const { results } = await db
      .prepare(
        `SELECT p.id FROM camila_personas p LEFT JOIN usuarios u ON u.id = p.usuario_id
          WHERE p.id IN (SELECT value FROM json_each(?1)) AND ${SIN_PRUEBA}`,
      )
      .bind(JSON.stringify(todas.slice(i, i + POR_TANDA)))
      .all<{ id: string }>();
    cuantas += results.length;
    if (results.length) {
      const ids = results.map((x) => x.id);
      const { medidos } = await medir(db, ids, { ahora, limite, repaso, guardados: [] });
      for (const { fila, cayo } of medidos.values()) {
        if (!esEstado(fila.estado)) continue;
        const { estado } = fila;
        asuntos.push({
          ...fila,
          ...partirRazon(fila.razon),
          estado,
          grupo: grupoDe(estado, fila.razon),
          cayo,
          evidencia: JSON.parse(fila.evidencia) as Evidencia[],
        });
      }
    }
    alAvanzar?.(Math.min(i + POR_TANDA, todas.length), todas.length);
  }
  return {
    reglas: VERSION_REGLAS,
    ahora: aSql(ahora),
    mensajes,
    personas: cuantas,
    asuntos,
    leidas: todas,
    historia: await historiaDe(db),
  };
}

/** Solo totales, sin un solo identificador: lo que se enseña en la pantalla de quien lo corre. */
export function totalesEnSeco({ asuntos }: Pick<Seco, 'asuntos'>) {
  const filas = (de: readonly AsuntoSeco[]): FilaContada[] =>
    de.map(({ estado, razon, depende }) => ({ estado, razon: conQuien(razon, depende), n: 1 }));
  const numeros = (de: readonly AsuntoSeco[]) => tresNumeros(filas(de));
  const temas = [...new Set(asuntos.map((a) => a.tema))];
  const sinConfirmar = asuntos.filter((a) => a.grupo !== 'con_prueba');
  return {
    total: asuntos.length,
    numeros: numeros(asuntos),
    ...desgloses(filas(asuntos)),
    estados: ESTADOS.map((clave) => ({
      clave,
      cuantos: asuntos.filter((a) => a.estado === clave).length,
    })),
    porTema: temas
      .map((tema) => {
        const suyos = asuntos.filter((a) => a.tema === tema);
        return { tema, total: suyos.length, numeros: numeros(suyos) };
      })
      .sort((a, b) => b.total - a.total || (a.tema < b.tema ? -1 : 1)),
    // Los que cumplían las seis y aun así no cuentan son los que volvieron (reabiertos).
    cayeron: [...CONDICIONES, null].map((condicion) => ({
      condicion,
      cuantos: sinConfirmar.filter((a) => a.cayo === condicion).length,
    })),
  };
}
