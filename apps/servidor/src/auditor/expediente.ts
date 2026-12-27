import type { Asunto } from './asuntos';
import { FUENTES } from './fuentes';
import type { Prueba } from './puerta';
import { aSql, type Clase, type Evidencia, HORA } from './reglas';

/** Una fila de una fuente de la lista: a esa hora, esa cosa quedó mal o quedó bien. */
export type Hecho = {
  tema: string;
  /** Sobre qué: el mismo documento, la misma recarga, la misma cuenta. */
  cosa: string;
  /** El tipo de documento, si es uno. */
  tipo?: string;
  lado: 'mal' | 'bien';
  clase: Clase;
  tabla: string;
  en: number;
  /** Mal porque espera que la atiendan, no porque la rechazaron. */
  espera?: boolean;
  /** Si quedó bien: ¿la misma fila dice que antes estaba mal? Nulo si no lo dice. */
  antesMal?: boolean | null;
  /** Pudo volver a quedar mal hasta esta hora sin dejar otra fila. */
  dudaHasta?: number;
};

export type Lectura = {
  tema: string;
  /** Las cinco condiciones que se miran tema por tema. */
  prueba: Omit<Prueba, 'todosLosTemas'>;
  /** La hora del hecho que arregló lo que constaba mal. */
  hecho: number | null;
  /** La hora de lo contrario, si es lo último que se sabe de esa cosa. */
  contraria: number | null;
  /** Lo que la persona ya hizo y espera aprobación. */
  paso: number | null;
  /** Consta que estaba mal y su plazo todavía corre. */
  espera: boolean;
  evidencia: Evidencia[];
};

const cuantasSi = (l: { antes: string; despues: string; contrario: string }) =>
  [l.antes, l.despues, l.contrario].filter((x) => x === 'si').length;

/** Lo que dicen los registros sobre un tema del asunto. Lo que no consta queda en «no se sabe». */
export function leerTema(
  tema: string,
  asunto: Pick<Asunto, 'respuesta' | 'fondos'>,
  hechos: readonly Hecho[],
  /** ¿Hay algo vigente en contra de esa cuenta: bloqueo, pedido, caso o ticket? */
  enContra: boolean,
  ahora: number,
): Lectura {
  const respuesta = asunto.respuesta ?? Infinity;
  const limite = respuesta + (FUENTES.get(tema)?.horas ?? 0) * HORA;
  const reclamos = asunto.fondos.filter(
    (f) => f.en <= respuesta && f.reclamo && f.temas.includes(tema),
  );
  const nombrados = reclamos.flatMap((f) => f.documentos);
  const cosas = new Map<string, Hecho[]>();
  for (const h of hechos)
    if (h.tema === tema && h.en <= ahora) cosas.set(h.cosa, [...(cosas.get(h.cosa) ?? []), h]);

  const lineas = [...cosas.values()].map((filas) => {
    const enOrden = [...filas].sort((a, b) => a.en - b.en);
    const previo = enOrden.filter((h) => h.en <= respuesta).at(-1);
    const despues = enOrden.filter((h) => h.en > respuesta && h.en <= limite);
    const bien = despues.find((h) => h.lado === 'bien');
    const esaEsLaCosa = nombrados.every((tipo) => tipo.test(bien?.tipo ?? ''));
    return {
      previo,
      bien,
      final: enOrden.at(-1),
      contraria: despues.filter((h) => h.lado === 'mal' && !h.espera).at(-1),
      paso: despues.filter((h) => h.lado === 'mal' && h.espera).at(-1),
      antes: !previo ? 'no_se_sabe' : previo.lado === 'mal' ? 'si' : 'no',
      despues: bien ? 'si' : 'no',
      contrario:
        !bien || typeof bien.antesMal !== 'boolean'
          ? 'no_se_sabe'
          : bien.antesMal && esaEsLaCosa
            ? 'si'
            : 'no',
    } as const;
  });
  const mejor = [...lineas].sort((a, b) => cuantasSi(b) - cuantasSi(a))[0];
  const arreglado = mejor && cuantasSi(mejor) === 3 ? mejor.bien : undefined;
  const contraria = lineas
    .flatMap((l) => (l.contraria && l.final === l.contraria ? [l.contraria] : []))
    .sort((a, b) => b.en - a.en)[0];
  const paso = lineas.flatMap((l) => (l.paso && l.final === l.paso ? [l.paso] : []))[0];

  const nadaEnContra = (): Prueba['nadaEnContra'] => {
    // Cualquier otra cosa suya del mismo tema que siga mal también cuenta: pudo ser la que reclamaba.
    if (enContra || lineas.some((l) => l.final?.lado === 'mal')) return 'no';
    if (!arreglado) return 'si';
    const posteriores = asunto.fondos.filter((f) => f.en >= arreglado.en);
    if (posteriores.some((f) => f.reclamo)) return 'no';
    const duda = [...cosas.values()]
      .flat()
      .some((h) => h.en <= arreglado.en && (h.dudaHasta ?? 0) >= arreglado.en);
    return posteriores.length || duda ? 'no_se_sabe' : 'si';
  };
  const anotar = (uso: Evidencia['uso'], h: Hecho | undefined): Evidencia[] =>
    h ? [{ tema, uso, clase: h.clase, tabla: h.tabla, en: aSql(h.en) }] : [];
  const antes = mejor?.antes ?? 'no_se_sabe';
  return {
    tema,
    prueba: {
      reclamo: reclamos.length ? 'si' : 'no',
      antes: asunto.respuesta === null ? 'no_se_sabe' : antes,
      despues: mejor?.despues ?? 'no',
      contrario: mejor?.contrario ?? 'no_se_sabe',
      nadaEnContra: nadaEnContra(),
    },
    hecho: arreglado?.en ?? null,
    contraria: contraria?.en ?? null,
    paso: paso?.en ?? null,
    espera: reclamos.length > 0 && antes === 'si' && !mejor?.bien && ahora < limite,
    evidencia: [
      ...anotar('antes', antes === 'si' ? mejor?.previo : undefined),
      ...anotar(arreglado ? 'buena' : 'no_cuenta', mejor?.bien),
      ...anotar('contraria', contraria),
      ...anotar('paso', paso),
    ],
  };
}
