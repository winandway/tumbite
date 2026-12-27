import type { Asunto } from './asuntos';
import type { Lectura } from './expediente';
import { cayoEn, type Condicion, type Prueba, puedeConfirmar } from './puerta';
import { aSql, DIA, DIAS_REABRE, type Estado, type Evidencia, type Razon } from './reglas';
import { esTema } from './temas';

export type Veredicto = {
  estado: Estado;
  razon: Razon;
  evidencia: Evidencia[];
  /** La primera de las seis condiciones que no se cumplió. Nula si se cumplieron todas. */
  cayo: Condicion | null;
};

/** Por qué no se sabe, según la condición en la que cayó. */
const RAZON_DE = new Map<Condicion | null, Razon>([
  ['reclamo', 'reclamo_no_claro'],
  ['antes', 'sin_antes'],
  ['despues', 'sin_despues'],
  ['contrario', 'otra_cosa'],
  ['nadaEnContra', 'queda_algo'],
  ['todosLosTemas', 'tema_sin_senal'],
]);

const cumpleElTema = (l: Lectura) => cayoEn({ ...l.prueba, todosLosTemas: 'si' }) === null;

/** La prueba completa del asunto: lo mejor que consta de un tema, y si todos los demás cumplen igual. */
export function pruebaDe(temas: readonly string[], lecturas: readonly Lectura[]): Prueba {
  const cuantas = (l: Lectura) => Object.values(l.prueba).filter((x) => x === 'si').length;
  const mejor = [...lecturas].sort((a, b) => cuantas(b) - cuantas(a))[0];
  return {
    // Ningún tema del asunto tiene fuente en la lista.
    ...(mejor?.prueba ?? {
      reclamo: 'no',
      antes: 'no_se_sabe',
      despues: 'no_se_sabe',
      contrario: 'no_se_sabe',
      nadaEnContra: 'no_se_sabe',
    }),
    todosLosTemas:
      temas.length > 0 && temas.every((t) => lecturas.some((l) => l.tema === t && cumpleElTema(l)))
        ? 'si'
        : 'no',
  };
}

/**
 * El estado de un asunto. Los dos «resuelto» solo salen de `puedeConfirmar`. Las palabras de la persona no
 * confirman: «ya pude» sin constancia es «Parcialmente resuelto»; «sigue igual» sí puede ser «Fallido».
 * «Reabierto» se mira aparte (`seReabre`), porque depende de lo que vino después.
 */
export function decidirEstado(d: {
  asunto: Pick<Asunto, 'temas' | 'respuesta' | 'equipo' | 'diceSi' | 'diceNo' | 'fondos'>;
  /** Una por cada tema con fuente en la lista. Puede haber menos que temas. */
  lecturas: readonly Lectura[];
  conCuenta: boolean;
  casoAbierto: boolean;
  ticketAbierto: boolean;
}): Veredicto {
  const { asunto, lecturas } = d;
  const prueba = pruebaDe(asunto.temas, lecturas);
  const cayo = cayoEn(prueba);
  const hora = (xs: readonly (number | null)[]) =>
    Math.max(-Infinity, ...xs.map((x) => x ?? -Infinity));
  const si = hora([asunto.diceSi, ...lecturas.map((l) => l.hecho)]);
  // Dijo que ya quedó, o quedó, y después reclama de lo mismo.
  const deAntes = new Set(asunto.fondos.filter((f) => f.en <= si).flatMap((f) => f.temas));
  const volvio = hora(
    asunto.fondos
      .filter((f) => Number.isFinite(si) && f.en > si && f.reclamo)
      // Si no se reconoce de qué se queja, puede ser de lo mismo.
      .filter((f) => f.temas.some((t) => deAntes.has(t) || !esTema(t)))
      .map((f) => f.en),
  );
  const no = hora([asunto.diceNo, volvio, ...lecturas.map((l) => l.contraria)]);
  const palabras = (uso: Evidencia['uso'], en: number | null): Evidencia[] =>
    en === null
      ? []
      : [{ tema: '', uso, clase: 'palabras', tabla: 'camila_mensajes', en: aSql(en) }];
  const evidencia = [
    ...lecturas.flatMap((l) => l.evidencia),
    ...palabras('no_cuenta', asunto.diceSi),
    ...palabras('contraria', Number.isFinite(volvio) ? volvio : asunto.diceNo),
  ];
  const queda = (estado: Estado, razon: Razon): Veredicto => ({ estado, razon, evidencia, cayo });

  if (Number.isFinite(no) && no >= si)
    return queda(
      'fallido',
      no === volvio
        ? 'volvio_a_reclamar'
        : no === asunto.diceNo
          ? 'dice_que_sigue'
          : 'senal_contraria',
    );
  if (d.casoAbierto) return queda('pendiente', 'caso_abierto');
  if (d.ticketAbierto) return queda('pendiente', 'ticket_abierto');
  const resuelto = puedeConfirmar(prueba, asunto.equipo);
  if (resuelto) return queda(resuelto, 'con_constancia');
  if (asunto.diceSi !== null) return queda('parcial', 'dice_que_ya');
  if (lecturas.some((l) => l.espera)) return queda('pendiente', 'plazo_corre');
  if (lecturas.some(cumpleElTema)) return queda('parcial', 'un_tema_de_varios');
  if (lecturas.some((l) => l.hecho !== null)) return queda('parcial', 'queda_algo');
  if (lecturas.some((l) => l.paso !== null)) return queda('parcial', 'falta_aprobacion');
  // Aquí termina el silencio, siempre.
  if (asunto.respuesta === null) return queda('sin_evidencia', 'sin_respuesta');
  if (!lecturas.length) return queda('sin_evidencia', 'tema_sin_senal');
  if (!d.conCuenta) return queda('sin_evidencia', 'sin_cuenta');
  return queda('sin_evidencia', RAZON_DE.get(cayo) ?? 'sin_despues');
}

/** ¿Volvió con el mismo tema dentro del plazo? Decir otra vez que ya quedó no es volver. */
export const seReabre = (
  resuelto: { tema: string; fin: number },
  siguiente: { tema: string; inicio: number; soloConfirma: boolean },
) =>
  siguiente.tema === resuelto.tema &&
  !siguiente.soloConfirma &&
  siguiente.inicio > resuelto.fin &&
  siguiente.inicio - resuelto.fin <= DIAS_REABRE * DIA;
