import { HORA, HORAS_AVISO, HORAS_ENTRE_ASUNTOS, ms } from './reglas';
import {
  comoSigue,
  diceQueSigue,
  diceQueYaPudo,
  documentosQueNombra,
  esCortesia,
  esReclamo,
  esTema,
  LOS_TEMAS,
  nombraAlgo,
  niegaLaRecarga,
  diceQueSiFunciono,
  preguntaPorLaApp,
  preguntaSiSeResolvio,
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
  /** De qué temas trae un reclamo concreto, tengan o no un registro con que comprobarlo. */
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

/** Lo que escribió, y si lo último que le habían dicho fue preguntarle si se resolvió. */
export type Dicho = { en: number; texto: string; preguntaron: boolean };

/** El asunto como estaba cuando ella volvió a escribir: un reclamo con lo que se le había contestado. */
export type Reclamo = {
  parte: Parte;
  fin: number;
  dichos: readonly Dicho[];
  diceNo: number | null;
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
  dichos: readonly Dicho[];
  /** El asunto como estaba antes de lo que ella escribió a esa hora o después. */
  hasta: (en: number) => Parte;
  /** Cada reclamo tiene su propio plazo: lo que ella escriba después no se lo corre. Falta el último. */
  reclamos: () => Reclamo[];
  /** ¿Dijo, hasta esa hora, que esa recarga no es suya? Entonces no la está reclamando. */
  niegaHasta: (en: number) => boolean;
  /** La última vez que dijo que ya quedó, hasta esa hora. */
  diceSiHasta: (en: number) => number | null;
  diceSi: number | null;
  diceNo: number | null;
  /** Solo saludos, gracias o emojis: no hay nada que medir. */
  soloCortesia: boolean;
};

type ConHora = Mensaje & { t: number };
/** `ya`: dice que ya quedó. Como un «gracias», no espera respuesta. */
type Leido = ConHora & { preguntaron: boolean; ya: boolean };
const deFondo = (m: Leido) => leer(m).cuenta;

/** Cada mensaje con lo que lo rodea: qué le acababan de preguntar y cuál era su última queja. */
function conContexto(suyo: readonly ConHora[]): Leido[] {
  let pregunta = false;
  let contestaron = false;
  let queja = '';
  return suyo.map((m) => {
    if (m.autor !== 'persona') {
      pregunta = preguntaSiSeResolvio(m.texto);
      contestaron = true;
      return { ...m, preguntaron: false, ya: false };
    }
    const preguntaron = pregunta;
    const ya = contestaron && diceQueYaPudo(m.texto, { preguntaron, queja });
    if (nombraAlgo(m.texto) && (esReclamo(m.texto) || diceQueSigue(m.texto))) queja = m.texto;
    // Lo que escriba después de contestar ya no contesta a esa pregunta.
    if (!esCortesia(m.texto)) pregunta = false;
    return { ...m, preguntaron, ya };
  });
}
const marcaDe = (m: Mensaje) => (m.herramienta ?? '').split(':')[0] ?? '';
/** Un aviso que salió solo: ni abre ni alarga un asunto. */
const esAviso = (m: Mensaje) => marcaDe(m) === 'aviso_trabada';
/** Con autor es una persona del equipo; sin él, la respuesta salió sola. */
const esDelEquipo = (m: Mensaje) => m.autor === 'equipo' && Boolean(m.autor_id);

function respuestaDeFondo(suyo: readonly Leido[]): number | null {
  // Si solo saludó, se mira desde su primer mensaje.
  let pregunta = 0;
  suyo.forEach((m, i) => {
    if (m.autor === 'persona' && deFondo(m)) pregunta = i;
  });
  const despues = suyo.slice(pregunta + 1);
  const primera = despues.findIndex((m) => m.autor !== 'persona');
  if (primera < 0) return null;
  const respuestas = despues.slice(primera);
  const corte = respuestas.findIndex((m) => m.autor === 'persona');
  return (corte < 0 ? respuestas : respuestas.slice(0, corte)).at(-1)?.t ?? null;
}

type LoLeido = {
  cuenta: boolean;
  niega: boolean;
  sigue: ReturnType<typeof comoSigue>;
  fondo: Parte['fondos'][number];
};
/** Cada mensaje se lee una sola vez: un asunto se mira entero y también reclamo por reclamo. */
const leidos = new WeakMap<Leido, LoLeido>();
function leer(m: Leido): LoLeido {
  const antes = leidos.get(m);
  if (antes) return antes;
  const nuevo = {
    cuenta: !m.ya && tieneFondo(m.texto),
    niega: niegaLaRecarga(m.texto),
    sigue: comoSigue(m.texto, m.preguntaron),
    fondo: {
      en: m.t,
      temas: temasDe([m.texto]),
      reclamo: esReclamo(m.texto),
      reclamaDe: LOS_TEMAS.filter((tema) => reclamaDe(tema, m.texto)),
      documentos: documentosQueNombra(m.texto),
    },
  };
  leidos.set(m, nuevo);
  return nuevo;
}

/**
 * Contar un problema por primera vez no es decir que sigue. Cuenta si lo dice con esas palabras, si probó lo que
 * le explicaron y no pudo, o si ya había preguntado o se había quejado de lo mismo antes de que le contestaran.
 */
function sigueDeVerdad(m: Leido, suyo: readonly Leido[]): boolean {
  const { sigue, fondo } = leer(m);
  if (sigue === null || sigue === 'lo_dice') return sigue !== null;
  const hastaAqui = suyo.slice(0, suyo.indexOf(m));
  const respuesta = hastaAqui.map((x) => x.autor !== 'persona').lastIndexOf(true);
  const antes = hastaAqui
    .slice(0, respuesta + 1)
    .filter((x) => x.autor === 'persona' && deFondo(x));
  if (sigue === 'probo') return antes.length > 0;
  // «No me deja» a secas no dice de qué: puede ser de lo que venía hablando.
  const deQue = (temas: readonly string[]) => temas.filter((t) => esTema(t) && t !== 'fallo_app');
  const suyos = deQue(fondo.temas);
  const yaFunciono = diceQueSiFunciono(m.texto);
  return antes.some((x) => {
    const { fondo: otro, sigue: ya } = leer(x);
    if (!otro.reclamo && ya === null && !preguntaPorLaApp(x.texto)) return false;
    const temas = deQue(otro.temas);
    if (temas.some((t) => suyos.includes(t))) return true;
    // Si dice que eso ya funcionó, lo que nombra es otra cosa mientras no conste que es la misma.
    return !yaFunciono && (!suyos.length || !temas.length);
  });
}

/** La misma parte sin el reclamo de la recarga: dijo que no es suya. */
export const sinRecarga = (parte: Parte): Parte => ({
  ...parte,
  fondos: parte.fondos.map((f) => ({
    ...f,
    reclamaDe: f.reclamaDe.filter((tema) => tema !== 'saldo_recarga'),
  })),
});

function parteDe(suyo: readonly Leido[], avisoPrevio: boolean): Parte {
  const deLaPersona = suyo.filter((m) => m.autor === 'persona');
  const respuestas = suyo.filter((m) => m.autor !== 'persona');
  const parte: Parte = {
    respuesta: respuestaDeFondo(suyo),
    camila: respuestas.some((m) => !esDelEquipo(m)),
    equipo: respuestas.some(esDelEquipo),
    temas: temasDe(
      deLaPersona.map((m) => m.texto),
      suyo.filter((m) => m.autor === 'camila').map(marcaDe),
      avisoPrevio,
    ),
    fondos: deLaPersona.filter(deFondo).map((m) => leer(m).fondo),
  };
  return deLaPersona.some((m) => leer(m).niega) ? sinRecarga(parte) : parte;
}

function cerrar(
  tramo: readonly ConHora[],
  avisoPrevio: boolean,
  { limite, primeros }: { limite: number; primeros: ReadonlySet<string> },
): Asunto | null {
  const primero = tramo.find((m) => m.autor === 'persona');
  if (!primero) return null;
  // Lo que se le dijo antes de que escribiera no es una respuesta a este asunto.
  const suyo = conContexto(tramo.slice(tramo.indexOf(primero)));
  const deLaPersona = suyo.filter((m) => m.autor === 'persona');
  const primeraRespuesta = suyo.findIndex((m) => m.autor !== 'persona');
  const despues =
    primeraRespuesta < 0
      ? []
      : suyo
          .slice(primeraRespuesta)
          .filter((m) => m.autor === 'persona' && !m.texto.startsWith('('));
  const ultimo = deLaPersona.filter((m) => m.r <= limite).at(-1);
  const noes = despues.filter((m) => sigueDeVerdad(m, suyo)).map((m) => m.t);
  const sies = despues.filter((m) => m.ya).map((m) => m.t);
  const dichos = deLaPersona.map((m) => ({
    en: m.t,
    texto: m.texto,
    preguntaron: m.preguntaron,
  }));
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
    dichos,
    soloCortesia: deLaPersona.every((m) => esCortesia(m.texto)),
    hasta: (en) => {
      const corte = suyo.findIndex((m) => m.autor === 'persona' && m.t >= en);
      if (corte < 0) return entero;
      const ya = partes.get(corte) ?? parteDe(suyo.slice(0, corte), avisoPrevio);
      partes.set(corte, ya);
      return ya;
    },
    reclamos: () =>
      suyo.flatMap((m, i) => {
        // Un «gracias» o un «hola» no abre otro plazo.
        if (m.autor !== 'persona' || !(deFondo(m) || noes.includes(m.t))) return [];
        const largo = suyo.slice(i + 1).findIndex((x) => x.autor === 'persona');
        if (largo < 0) return [];
        const hastaAhi = suyo.slice(0, i + 1 + largo);
        const cuantos = hastaAhi.filter((x) => x.autor === 'persona').length;
        return [
          {
            parte: parteDe(hastaAhi, avisoPrevio),
            fin: (hastaAhi.at(-1) ?? m).t,
            dichos: dichos.slice(0, cuantos),
            diceNo: noes.filter((t) => t <= m.t).at(-1) ?? null,
          },
        ];
      }),
    niegaHasta: (en) => deLaPersona.some((m) => m.t <= en && leer(m).niega),
    diceSiHasta: (en) => sies.filter((t) => t <= en).at(-1) ?? null,
    diceSi: sies.at(-1) ?? null,
    diceNo: noes.at(-1) ?? null,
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
