import { HORA, HORAS_AVISO, HORAS_ENTRE_ASUNTOS, ms } from './reglas';
import { FUENTES } from './fuentes';
import {
  diceQueSigue,
  diceQueYa,
  documentosQueNombra,
  esReclamo,
  niegaLaRecarga,
  reclamaDe,
  temasDe,
  tieneFondo,
} from './temas';

/** Un mensaje tal como está en `camila_mensajes` (`r` es su lugar en la tabla). */
export type Mensaje = {
  r: number;
  id: string;
  persona_id: string;
  canal: string;
  autor: 'persona' | 'camila' | 'equipo';
  autor_id: string | null;
  texto: string;
  herramienta: string | null;
  creado_en: string;
};

/** Un mensaje de la persona con algo de fondo: de qué habla y si reclama. */
export type Fondo = {
  en: number;
  temas: readonly string[];
  reclamo: boolean;
  /** De qué temas con fuente trae el reclamo concreto que esa fuente puede comprobar. */
  reclamaDe: readonly string[];
  /** Qué documentos nombra (cada uno, la prueba que tiene que cumplir el suyo). */
  documentos: readonly RegExp[];
};

/** Lo que hace falta para decidir: del asunto entero, o solo hasta una hora. */
export type Parte = {
  /**
   * La respuesta de fondo: la última que contesta al último mensaje con algo de fondo. La que solo
   * contesta un «gracias» no la corre. Nula si ese mensaje se quedó sin respuesta.
   */
  respuesta: number | null;
  camila: boolean;
  equipo: boolean;
  temas: string[];
  fondos: Fondo[];
};

export type Asunto = Parte & {
  /** El id del primer mensaje de la persona: repasar el mismo tramo no crea otro asunto. */
  id: string;
  personaId: string;
  canal: string;
  inicio: number;
  fin: number;
  /** El último mensaje de la persona ya leído por la vuelta (nulo si todos son de más adelante). */
  ultimo: { id: string; en: string } | null;
  /** Todo lo que escribió la persona, para mirar qué dijo después de que algo quedó bien. */
  dichos: readonly { en: number; texto: string }[];
  /** El asunto como estaba antes de lo que ella escribió a esa hora o después. */
  hasta: (en: number) => Parte;
  diceSi: number | null;
  diceNo: number | null;
};

type ConHora = Mensaje & { t: number };
const marcaDe = (m: Mensaje) => (m.herramienta ?? '').split(':')[0] ?? '';
/** Un aviso que salió solo: ni abre ni alarga un asunto. */
const esAviso = (m: Mensaje) => marcaDe(m) === 'aviso_trabada';
/** Con autor es una persona del equipo; sin él, la respuesta salió sola. */
const esDelEquipo = (m: Mensaje) => m.autor === 'equipo' && Boolean(m.autor_id);

function respuestaDeFondo(suyo: readonly ConHora[]): number | null {
  // Si solo saludó, se mira desde su primer mensaje.
  let pregunta = 0;
  suyo.forEach((m, i) => {
    if (m.autor === 'persona' && tieneFondo(m.texto)) pregunta = i;
  });
  const despues = suyo.slice(pregunta + 1);
  const primera = despues.findIndex((m) => m.autor !== 'persona');
  if (primera < 0) return null;
  const respuestas = despues.slice(primera);
  const corte = respuestas.findIndex((m) => m.autor === 'persona');
  return (corte < 0 ? respuestas : respuestas.slice(0, corte)).at(-1)?.t ?? null;
}

function parteDe(suyo: readonly ConHora[], avisoPrevio: boolean): Parte {
  const deLaPersona = suyo.filter((m) => m.autor === 'persona');
  const respuestas = suyo.filter((m) => m.autor !== 'persona');
  // Si en algún mensaje dice que esa recarga no es suya, no la está reclamando.
  const fuentes = [...FUENTES.keys()].filter(
    (tema) => tema !== 'saldo_recarga' || !deLaPersona.some((m) => niegaLaRecarga(m.texto)),
  );
  return {
    respuesta: respuestaDeFondo(suyo),
    camila: respuestas.some((m) => !esDelEquipo(m)),
    equipo: respuestas.some(esDelEquipo),
    temas: temasDe(
      deLaPersona.map((m) => m.texto),
      suyo.filter((m) => m.autor === 'camila').map(marcaDe),
      avisoPrevio,
    ),
    fondos: deLaPersona
      .filter((m) => tieneFondo(m.texto))
      .map((m) => ({
        en: m.t,
        temas: temasDe([m.texto]),
        reclamo: esReclamo(m.texto),
        reclamaDe: fuentes.filter((tema) => reclamaDe(tema, m.texto)),
        documentos: documentosQueNombra(m.texto),
      })),
  };
}

function cerrar(
  tramo: readonly ConHora[],
  avisoPrevio: boolean,
  { limite, primeros }: { limite: number; primeros: ReadonlySet<string> },
): Asunto | null {
  const primero = tramo.find((m) => m.autor === 'persona');
  if (!primero) return null;
  // Lo que se le dijo antes de que escribiera no es una respuesta a este asunto.
  const suyo = tramo.slice(tramo.indexOf(primero));
  const deLaPersona = suyo.filter((m) => m.autor === 'persona');
  const primeraRespuesta = suyo.findIndex((m) => m.autor !== 'persona');
  const despues =
    primeraRespuesta < 0
      ? []
      : suyo
          .slice(primeraRespuesta)
          .filter((m) => m.autor === 'persona' && !m.texto.startsWith('('));
  const ultimo = deLaPersona.filter((m) => m.r <= limite).at(-1);
  const entero = parteDe(suyo, avisoPrevio);
  const partes = new Map<number, Parte>();
  return {
    // Si ya estaba guardado conserva su nombre, aunque ahora le haya llegado un mensaje más viejo.
    id: suyo.find((m) => primeros.has(m.id))?.id ?? primero.id,
    personaId: primero.persona_id,
    canal: primero.canal,
    inicio: primero.t,
    fin: (suyo.at(-1) ?? primero).t,
    ultimo: ultimo ? { id: ultimo.id, en: ultimo.creado_en } : null,
    ...entero,
    dichos: deLaPersona.map((m) => ({ en: m.t, texto: m.texto })),
    hasta: (en) => {
      const corte = suyo.findIndex((m) => m.autor === 'persona' && m.t >= en);
      if (corte < 0) return entero;
      const ya = partes.get(corte) ?? parteDe(suyo.slice(0, corte), avisoPrevio);
      partes.set(corte, ya);
      return ya;
    },
    diceSi: despues.filter((m) => diceQueYa(m.texto)).at(-1)?.t ?? null,
    diceNo: despues.filter((m) => diceQueSigue(m.texto)).at(-1)?.t ?? null,
  };
}

/**
 * Los asuntos de UNA persona. Lo anterior a `desde` solo sirve para saber si le había llegado un
 * aviso. `limite`: hasta qué lugar de la tabla leyó esta vuelta (lo de más adelante se cuenta en el
 * asunto, pero no se da por leído). `primeros`: los asuntos ya guardados, que conservan su nombre.
 */
export function armarAsuntos(
  mensajes: readonly Mensaje[],
  {
    desde = 0,
    limite = Number.MAX_SAFE_INTEGER,
    primeros = new Set(),
  }: { desde?: number; limite?: number; primeros?: ReadonlySet<string> } = {},
): Asunto[] {
  const enOrden = mensajes
    .flatMap((m) => {
      const t = ms(m.creado_en);
      return t === null ? [] : [{ ...m, t }];
    })
    .sort(
      (a, b) => a.t - b.t || Number(primeros.has(b.id)) - Number(primeros.has(a.id)) || a.r - b.r,
    );
  const salida: Asunto[] = [];
  let tramo: ConHora[] = [];
  let aviso: number | null = null;
  let avisoPrevio = false;
  const guardar = () => {
    const a = cerrar(tramo, avisoPrevio, { limite, primeros });
    if (a) salida.push(a);
    tramo = [];
  };
  for (const m of enOrden) {
    if (esAviso(m)) {
      aviso = m.t;
      continue;
    }
    if (m.t < desde) continue;
    const anterior = tramo.at(-1);
    if (anterior && m.t - anterior.t >= HORAS_ENTRE_ASUNTOS * HORA) guardar();
    if (!tramo.length) avisoPrevio = aviso !== null && m.t - aviso <= HORAS_AVISO * HORA;
    tramo.push(m);
  }
  guardar();
  return salida;
}
