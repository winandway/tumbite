import type { Asunto, Parte } from './asuntos';
import type { Quien } from './depende';
import { FUENTES } from './fuentes';
import type { Prueba } from './puerta';
import { aSql, type Clase, type Evidencia, HORA, HORAS_ENTRE_ASUNTOS } from './reglas';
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
  /** No consta cómo quedó: sirve para no confirmar, nunca para acusar. */
  noConsta?: boolean;
  /** Si quedó mal: a quién le toca, si la misma fila lo dice. */
  quien?: Quien;
};

type SigueMal = 'sigue_sin_atender' | 'sigue_rechazado' | 'se_atendio_tarde';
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
  /** Cuándo pasó lo contrario, si es lo último que se supo a tiempo de la cosa que reclamó. */
  contraria: number | null;
  /** Lo que reclamó sigue mal pasado su plazo, o se atendió después. */
  sigueMal: SigueMal | null;
  /** Lo que reclamó sigue esperando o rechazado: no se deja de mirar. */
  sigueVivo: boolean;
  /** Lo que la persona ya hizo y espera aprobación. */
  paso: number | null;
  /** Todavía no se puede decir: corre el plazo, o nadie le contestó y lo suyo espera al equipo. */
  espera: 'plazo_corre' | 'falta_aprobacion' | null;
  /** De quién depende, según el registro de lo que reclamó. */
  quien: Quien;
  evidencia: Evidencia[];
};

const cuantasSi = (l: { antes: string; despues: string; contrario: string }) =>
  [l.antes, l.despues, l.contrario].filter((x) => x === 'si').length;

/** Lo último que consta de una cosa: ¿sigue mal, y por qué? */
function queSigue(h: Hecho | undefined): Exclude<SigueMal, 'se_atendio_tarde'> | null {
  if (!h || h.lado === 'bien' || h.noConsta) return null;
  if (h.espera) return 'sigue_sin_atender';
  return h.clase === 'documento_rechazado' ? 'sigue_rechazado' : null;
}

/**
 * Lo que reclamó, desde que se cumplió el plazo hasta hoy: cómo está, o cómo estaba cuando se atendió tarde.
 * Cada paso tiene su propio plazo, desde que pasó o desde la respuesta. Sin respuesta no hay plazo.
 */
function seguir(filas: readonly Hecho[], cierre: Hecho, respuesta: number | null, plazo: number) {
  const vence = (h: Hecho) => (respuesta === null ? null : Math.max(respuesta, h.en) + plazo);
  let actual = cierre;
  for (const h of filas.slice(filas.indexOf(cierre) + 1)) {
    if (!queSigue(actual)) break;
    const hasta = vence(actual);
    // Si la fila no dice cómo estaba antes, su hora pudo reescribirse: no prueba que fue tarde.
    if (hasta !== null && h.en > hasta && h.antesMal !== null && !h.noConsta)
      // Volver a subir el papel no lo atiende: queda como estaba al vencer, y ya no cambia.
      return h.clase === 'documento_subido'
        ? { actual, tarde: undefined, hasta, fijo: true }
        : { actual, tarde: h, hasta, fijo: true };
    actual = h;
  }
  return { actual, tarde: undefined, hasta: queSigue(actual) ? vence(actual) : null, fijo: false };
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
  const { respuesta } = asunto;
  const plazo = (FUENTES.get(tema)?.horas ?? 0) * HORA;
  // Hasta dónde se mira: el plazo desde la respuesta. Sin respuesta, hasta que se cierra el asunto.
  const limite =
    respuesta === null
      ? (dichos.at(-1)?.en ?? ahora) + HORAS_ENTRE_ASUNTOS * HORA
      : respuesta + plazo;
  const reclamos = asunto.fondos.filter(
    (f) => (respuesta === null || f.en <= respuesta) && f.reclamaDe.includes(tema),
  );
  const reclamo = reclamos.at(-1);
  const nombrados = reclamos.flatMap((f) => f.documentos);
  const cosas = new Map<string, Hecho[]>();
  for (const h of hechos)
    if (h.tema === tema && h.en <= ahora) cosas.set(h.cosa, [...(cosas.get(h.cosa) ?? []), h]);

  const lineas = [...cosas.values()].flatMap((sinOrden) => {
    const filas = [...sinOrden].sort((a, b) => a.en - b.en);
    const cierre = filas.filter((h) => h.en <= limite).at(-1);
    // Empezó después del plazo: no es de este asunto.
    if (!cierre) return [];
    const ventana =
      respuesta === null ? [] : filas.filter((h) => h.en > respuesta && h.en <= limite);
    return [
      {
        filas,
        cierre,
        ventana,
        previo: respuesta === null ? undefined : filas.filter((h) => h.en <= respuesta).at(-1),
        alReclamar: reclamo && filas.filter((h) => h.en <= reclamo.en).at(-1),
        bien: ventana.find((h) => h.lado === 'bien'),
      },
    ];
  });
  type Linea = (typeof lineas)[number];

  // La cosa que reclamó: la cuenta, la única recarga que ya había pedido y no estaba aprobada, o el papel que
  // nombró. Si no se sabe cuál de varias es, lo que le pase a una no dice nada de su reclamo.
  const nombrada = ({ cierre }: Linea) => nombrados.every((tipo) => tipo.test(cierre.tipo ?? ''));
  const candidatas = lineas.filter((l) => {
    if (!reclamo) return false;
    if (tema === 'conectarse') return true;
    if (tema === 'saldo_recarga') return l.alReclamar?.lado === 'mal';
    return nombrados.length > 0 && l.previo?.lado !== 'bien' && nombrada(l);
  });
  const suya = candidatas.length === 1 ? candidatas[0] : undefined;

  const consta = (l: Linea) => {
    // Una recarga pedida o un papel subido después del reclamo no es lo que reclamaba.
    const conocida =
      !l.previo?.noConsta &&
      (tema === 'conectarse' || (l.alReclamar !== undefined && !l.alReclamar.noConsta));
    // El papel tiene que constar mal desde antes de que lo reclamara.
    const mal =
      l.previo?.lado === 'mal' &&
      (tema !== 'documentos_aprobacion' || l.alReclamar?.lado === 'mal');
    const esaEs = tema === 'saldo_recarga' ? l === suya : nombrada(l);
    return {
      linea: l,
      antes: !l.previo || !conocida ? 'no_se_sabe' : mal ? 'si' : 'no',
      despues: l.bien ? 'si' : 'no',
      contrario:
        typeof l.bien?.antesMal !== 'boolean'
          ? 'no_se_sabe'
          : l.bien.antesMal && esaEs
            ? 'si'
            : 'no',
    } as const;
  };
  const mejor = lineas.map(consta).sort((a, b) => cuantasSi(b) - cuantasSi(a))[0];
  const bien = mejor?.linea.bien;
  const arreglado = reclamo && mejor && cuantasSi(mejor) === 3 ? bien : undefined;

  const hoy = suya && seguir(suya.filas, suya.cierre, respuesta, plazo);
  const sigue = hoy && !hoy.tarde ? queSigue(hoy.actual) : null;
  const vencido = hoy?.hasta != null && ahora > hoy.hasta;
  const sigueMal = hoy?.tarde ? 'se_atendio_tarde' : vencido ? sigue : null;
  const ultimo = suya?.ventana.at(-1);
  const contraria =
    ultimo?.lado === 'mal' && !ultimo.espera && !ultimo.noConsta ? ultimo : undefined;
  const paso = lineas
    .map((l) => (l === suya && hoy ? hoy.actual : l.cierre))
    .find((h) => h.espera && respuesta !== null && h.en > respuesta);

  // Después del hecho, solo un acuse o un tema claramente distinto lo dejan en pie.
  const escritos = arreglado
    ? dichos
        .filter((d) => d.en >= arreglado.en)
        .map((d) => ({ dice: loQueDice(d.texto, asunto.temas, d.preguntaron), en: d.en }))
    : [];
  const escrito =
    escritos.flatMap((d) => (d.dice === 'contra' ? [{ dice: d.dice, en: d.en }] : []))[0] ??
    escritos.flatMap((d) => (d.dice === 'no_se_reconoce' ? [{ dice: d.dice, en: d.en }] : []))[0] ??
    null;

  const enRegistros = (): Prueba['nadaEnContra'] => {
    // Cualquier otra cosa suya del mismo tema que siga mal también cuenta: pudo ser la que reclamaba.
    if (enContra || lineas.some((l) => l.cierre.lado === 'mal')) return 'no';
    const duda =
      arreglado &&
      lineas.some((l) =>
        l.filas.some((h) => h.en <= arreglado.en && (h.dudaHasta ?? 0) >= arreglado.en),
      );
    return duda ? 'no_se_sabe' : 'si';
  };
  const nadaEnContra = (): Prueba['nadaEnContra'] => {
    const dicen = enRegistros();
    if (dicen === 'no' || escrito?.dice === 'contra') return 'no';
    return escrito ? 'no_se_sabe' : dicen;
  };
  const espera = (): Lectura['espera'] => {
    if (respuesta === null) return sigue === 'sigue_sin_atender' ? 'falta_aprobacion' : null;
    return reclamo && mejor?.antes === 'si' && !bien && ahora < limite ? 'plazo_corre' : null;
  };
  const anotar = (uso: Evidencia['uso'], h: Hecho | undefined): Evidencia[] =>
    h
      ? [
          {
            tema,
            uso,
            clase: h.clase,
            tabla: h.tabla,
            en: aSql(h.en),
            ...(h.tipo ? { tipo: h.tipo } : {}),
          },
        ]
      : [];
  const elPaso = sigue === 'sigue_sin_atender' ? hoy?.actual : paso;
  // Los otros papeles suyos que siguen mal: que se vea cuál falta.
  const otros =
    tema === 'documentos_aprobacion'
      ? lineas
          .filter((l) => l !== suya && l.cierre !== elPaso && queSigue(l.cierre))
          .flatMap((l) => anotar(l.cierre.espera ? 'paso' : 'contraria', l.cierre))
      : [];
  const rechazado = sigueMal === 'sigue_rechazado' ? hoy?.actual : undefined;
  return {
    tema,
    prueba: {
      reclamo: reclamo ? 'si' : 'no',
      antes: mejor?.antes ?? 'no_se_sabe',
      despues: mejor?.despues ?? 'no',
      contrario: mejor?.contrario ?? 'no_se_sabe',
      nadaEnContra: nadaEnContra(),
    },
    hecho: arreglado?.en ?? null,
    escrito,
    salvoLoEscrito: arreglado !== undefined && enRegistros() === 'si',
    contraria: contraria?.en ?? null,
    sigueMal,
    sigueVivo: sigue !== null && !hoy?.fijo,
    paso: paso?.en ?? null,
    espera: espera(),
    quien: (hoy?.actual.lado === 'mal' && hoy.actual.quien) || 'sin_saber',
    evidencia: [
      ...anotar('antes', mejor?.antes === 'si' ? mejor.linea.previo : undefined),
      ...anotar(arreglado ? 'buena' : 'no_cuenta', bien ?? hoy?.tarde),
      ...anotar('contraria', contraria ?? rechazado),
      ...anotar('paso', elPaso),
      ...otros,
    ],
  };
}
