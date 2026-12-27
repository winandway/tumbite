import type { Asunto } from './asuntos';
import { aSql, DIA, DIAS_REABRE, type Estado, type Evidencia, type Razon } from './reglas';
import { REGLAS_DE_TEMA, type Lectura } from './senales';

export type Veredicto = { estado: Estado; razon: Razon; evidencia: Evidencia[] };

/**
 * El estado de un asunto. El orden es el del diseño y gana el primero que se cumpla; «Reabierto» se
 * mira aparte (`seReabre`), porque depende de lo que vino después. El silencio termina siempre en
 * «Sin evidencia suficiente», esté como esté el caso.
 */
export function decidirEstado(d: {
  asunto: Pick<Asunto, 'temas' | 'respuesta' | 'equipo' | 'diceSi' | 'diceNo'>;
  /** Una por cada tema que se puede comprobar en su cuenta. Puede haber menos que temas. */
  lecturas: readonly Lectura[];
  conCuenta: boolean;
  casoAbierto: boolean;
  ticketAbierto: boolean;
}): Veredicto {
  const { asunto, lecturas } = d;
  const buenas = lecturas.filter((l) => l.resultado === 'buena');
  const contrarias = lecturas.filter((l) => l.resultado === 'contraria');
  const ultima = (ls: readonly Lectura[], dicho: number | null) =>
    Math.max(dicho ?? -Infinity, ...ls.map((l) => l.en ?? -Infinity));
  const si = ultima(buenas, asunto.diceSi);
  const no = ultima(contrarias, asunto.diceNo);
  const palabras = (uso: 'buena' | 'contraria', en: number | null): Evidencia[] =>
    en === null
      ? []
      : [{ tema: '', uso, clase: 'palabras', tabla: 'camila_mensajes', en: aSql(en) }];
  const evidencia = [
    ...lecturas.flatMap((l) => l.evidencia),
    ...palabras('buena', asunto.diceSi),
    ...palabras('contraria', asunto.diceNo),
  ];
  const queda = (estado: Estado, razon: Razon): Veredicto => ({ estado, razon, evidencia });

  if (Number.isFinite(no) && no >= si)
    return queda('fallido', asunto.diceNo === no ? 'dice_que_sigue' : 'senal_contraria');
  if (d.casoAbierto) return queda('pendiente', 'caso_abierto');
  if (d.ticketAbierto) return queda('pendiente', 'ticket_abierto');
  const loDijo = asunto.diceSi !== null && asunto.diceSi > no;
  if (!loDijo && lecturas.some((l) => l.resultado === 'corre'))
    return queda('pendiente', 'plazo_corre');
  // Cuentan TODOS los temas del asunto: del que no tiene señal no se sabe, así que no está confirmado.
  if (loDijo || (buenas.length > 0 && buenas.length === asunto.temas.length))
    return queda(
      asunto.equipo ? 'resuelto_persona' : 'resuelto_confirmado',
      buenas.length ? 'senal_nueva' : 'dice_que_ya',
    );
  if (buenas.length) return queda('parcial', 'un_tema_de_varios');
  if (lecturas.some((l) => l.resultado === 'paso')) return queda('parcial', 'falta_aprobacion');
  if (asunto.respuesta === null) return queda('sin_evidencia', 'sin_respuesta');
  if (!lecturas.length)
    return queda(
      'sin_evidencia',
      !d.conCuenta && asunto.temas.some((t) => REGLAS_DE_TEMA.has(t))
        ? 'sin_cuenta'
        : 'tema_sin_senal',
    );
  // Entre varias razones, la que más explica: ya estaba, no hay historia o no llegó ninguna.
  const razones = lecturas.map((l) => l.razon);
  return queda(
    'sin_evidencia',
    razones.find((r) => r === 'ya_estaba') ??
      razones.find((r) => r === 'sin_historia') ??
      'sin_senal',
  );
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
