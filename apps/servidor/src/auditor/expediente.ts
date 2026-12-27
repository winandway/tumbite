import type { Asunto, Parte } from './asuntos';
import type { Quien } from './depende';
import { FUENTES } from './fuentes';
import type { Prueba } from './puerta';
import { aSql, type Clase, type Evidencia, HORA } from './reglas';
import { loQueDice } from './temas';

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
  /** Quedó mal sin que nadie lo anotara: sirve para no confirmar, nunca para acusar. */
  noConsta?: boolean;
};

export type Lectura = {
  tema: string;
  /** Las cinco condiciones que se miran tema por tema. */
  prueba: Omit<Prueba, 'todosLosTemas'>;
  /** La hora del hecho que arregló lo que constaba mal. */
  hecho: number | null;
  /** Lo que la persona escribió después de ese hecho, si quita la confirmación. */
  escrito: { dice: 'contra' | 'no_se_reconoce'; en: number } | null;
  /** Cumple las cinco condiciones del tema, sin mirar lo que escribió después. */
  salvoLoEscrito: boolean;
  /** Lo contrario, si es lo último que se sabe de la cosa que reclamó. */
  contraria: { en: number; clase: Clase } | null;
  /** Lo que reclamó sigue mal, y ya pasó su plazo. */
  sigueMal: 'sigue_sin_atender' | 'sigue_rechazado' | null;
  /** Cuándo se cumple ese plazo, si todavía corre. */
  mirarHasta: number | null;
  /** Lo que la persona ya hizo y espera aprobación. */
  paso: number | null;
  /** Consta que estaba mal y su plazo todavía corre. */
  espera: boolean;
  evidencia: Evidencia[];
};

const cuantasSi = (l: { antes: string; despues: string; contrario: string }) =>
  [l.antes, l.despues, l.contrario].filter((x) => x === 'si').length;

/** Lo último que consta de una cosa: ¿sigue mal, y por qué? */
function queSigue(h: Hecho | undefined): Lectura['sigueMal'] {
  if (!h || h.lado === 'bien' || h.noConsta) return null;
  if (h.espera) return 'sigue_sin_atender';
  return h.clase === 'documento_rechazado' ? 'sigue_rechazado' : null;
}

/**
 * A quién espera cada recarga y cada papel de esa cuenta que hoy sigue mal, haya hablado de eso o no: pudo
 * ser lo que la frena. Una recarga rechazada, o lo que nadie anotó, no se sabe.
 */
export function quienesEsperan(hechos: readonly Hecho[], ahora: number): Quien[] {
  const ultimos = new Map<string, Hecho>();
  for (const h of hechos) {
    const ya = ultimos.get(h.cosa);
    if (h.en <= ahora && (!ya || h.en >= ya.en)) ultimos.set(h.cosa, h);
  }
  return [...ultimos.values()].flatMap((h): Quien[] => {
    if (h.lado === 'bien' || h.tema === 'conectarse') return [];
    const que = queSigue(h);
    return [que === 'sigue_sin_atender' ? 'equipo' : que ? 'persona' : 'sin_saber'];
  });
}

/** Lo que dicen los registros sobre un tema del asunto. Lo que no consta queda en «no se sabe». */
export function leerTema(
  tema: string,
  asunto: Pick<Parte, 'respuesta' | 'fondos' | 'temas'>,
  /** Todo lo que escribió la persona en el asunto entero. */
  dichos: Asunto['dichos'],
  hechos: readonly Hecho[],
  /** ¿Hay algo vigente en contra de esa cuenta: bloqueo, pedido, caso o ticket? */
  enContra: boolean,
  ahora: number,
): Lectura {
  const respuesta = asunto.respuesta ?? Infinity;
  const plazo = (FUENTES.get(tema)?.horas ?? 0) * HORA;
  const limite = respuesta + plazo;
  const reclamos = asunto.fondos.filter((f) => f.en <= respuesta && f.reclamaDe.includes(tema));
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
  const arreglado = reclamos.length && mejor && cuantasSi(mejor) === 3 ? mejor.bien : undefined;

  // La cosa que reclamó: la cuenta, la única recarga que estaba mal o el papel que nombró. Si no se sabe
  // cuál de varias es, lo que le pase a una no dice nada de su reclamo.
  const candidatas = lineas.filter((l) => {
    if (!reclamos.length) return false;
    if (tema === 'conectarse') return true;
    if (tema === 'saldo_recarga') return l.previo?.lado === 'mal';
    return (
      nombrados.length > 0 &&
      l.previo?.lado !== 'bien' &&
      nombrados.every((tipo) => tipo.test(l.final?.tipo ?? ''))
    );
  });
  const suya = candidatas.length === 1 ? candidatas[0] : undefined;
  const contraria = suya?.contraria && suya.final === suya.contraria ? suya.contraria : undefined;
  const sigue = queSigue(suya?.final);
  const vence = sigue ? Math.max(respuesta, suya?.final?.en ?? 0) + plazo : 0;
  const sigueMal = ahora >= vence ? sigue : null;
  const paso = lineas.flatMap((l) => (l.paso && l.final === l.paso ? [l.paso] : []))[0];

  // Después del hecho, solo un acuse o un tema claramente distinto lo dejan en pie.
  const escritos = arreglado
    ? dichos
        .filter((d) => d.en >= arreglado.en)
        .map((d) => ({ dice: loQueDice(d.texto, asunto.temas), en: d.en }))
    : [];
  const escrito =
    escritos.flatMap((d) => (d.dice === 'contra' ? [{ dice: d.dice, en: d.en }] : []))[0] ??
    escritos.flatMap((d) => (d.dice === 'no_se_reconoce' ? [{ dice: d.dice, en: d.en }] : []))[0] ??
    null;

  const enRegistros = (): Prueba['nadaEnContra'] => {
    // Cualquier otra cosa suya del mismo tema que siga mal también cuenta: pudo ser la que reclamaba.
    if (enContra || lineas.some((l) => l.final?.lado === 'mal')) return 'no';
    const duda =
      arreglado &&
      [...cosas.values()]
        .flat()
        .some((h) => h.en <= arreglado.en && (h.dudaHasta ?? 0) >= arreglado.en);
    return duda ? 'no_se_sabe' : 'si';
  };
  const nadaEnContra = (): Prueba['nadaEnContra'] => {
    const consta = enRegistros();
    if (consta === 'no' || escrito?.dice === 'contra') return 'no';
    return escrito ? 'no_se_sabe' : consta;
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
    escrito,
    salvoLoEscrito: arreglado !== undefined && enRegistros() === 'si',
    contraria: contraria ? { en: contraria.en, clase: contraria.clase } : null,
    sigueMal,
    mirarHasta: ahora < vence ? vence : null,
    paso: paso?.en ?? null,
    espera: reclamos.length > 0 && antes === 'si' && !mejor?.bien && ahora < limite,
    evidencia: [
      ...anotar('antes', antes === 'si' ? mejor?.previo : undefined),
      ...anotar(arreglado ? 'buena' : 'no_cuenta', mejor?.bien),
      ...anotar(
        'contraria',
        contraria ?? (sigueMal === 'sigue_rechazado' ? suya?.final : undefined),
      ),
      ...anotar('paso', sigueMal === 'sigue_sin_atender' ? suya?.final : paso),
    ],
  };
}
