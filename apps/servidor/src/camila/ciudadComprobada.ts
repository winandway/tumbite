/* eslint-disable security/detect-non-literal-regexp, security/detect-unsafe-regex, security/detect-object-injection -- los patrones son piezas fijas de este archivo y nombres de ciudades escapados de la base; se aplican frase por frase a lo que escribe Camila, y los índices son números o idiomas propios */
import { estadoDeZona, nombreEstado } from '../gerenteDelEstado';
import type { Env } from '../env';
import type { IdiomaCamila } from './identidad';
import { type CiudadAbierta, type MapaDeCiudades, leerMapaDeCiudades } from './dondeFunciona';
import { esChino } from './idioma';

/**
 * C-CAMILA-CIUDAD-COMPROBADA (27 dic 2026) — todos los países, todos los canales.
 *
 * Lo que Camila AFIRMA de una ciudad o de sus servicios se compara con la base antes de enviarse. Las
 * instrucciones ya le prohibían negar una ciudad (C-CAMILA-CIUDADES-DE-LA-BASE) y diez horas después lo
 * volvió a hacer, con su propia frase vieja delante en el historial: una instrucción no es un candado.
 *
 * Dos barreras con la misma función: a la salida (`conCaso`, por donde pasa toda respuesta) y a la entrada
 * (el historial y el resumen que recibe el modelo). Lo guardado en la conversación no se cambia.
 * Solo se cambia la frase falsa: una respuesta que no contradice la base sale idéntica, letra por letra.
 */
type Lugar = {
  nombre: string;
  /** Lo abierto hoy ahí (en un estado, lo de todas sus ciudades). */
  servicios: CiudadAbierta['servicios'];
  /** Solo en un estado: sus ciudades con viajes. */
  ciudades?: string[];
};

export type Comprobacion = { texto: string; cambio: boolean };

export const sinAcentos = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, ' ');

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const DE_PRUEBAS = /\((?:pruebas|test)\)/i;
/** Lleva y trae personas: es de lo que se habla al decir «carreras», «viajes» o «hay servicio». */
const VIAJES = new Set(['moto', 'carro']);
const conViajes = (l: Lugar) => l.servicios.some((s) => VIAJES.has(s.id));

/** «Puerto Ordaz y San Félix (Ciudad Guayana)» se nombra de tres maneras. */
const formasDe = (nombre: string) => [
  nombre,
  ...nombre
    .replace(/[()]/g, '|')
    .split(/\||\sy\s/)
    .map((x) => x.trim())
    .filter((x) => x.length > 3),
];

type Indice = { lugares: Lugar[]; porForma: Map<string, number>; busca: RegExp | null };

function indexar(mapa: MapaDeCiudades): Indice {
  const lugares: Lugar[] = [];
  const porForma = new Map<string, number>();
  const poner = (l: Lugar, formas: string[]) => {
    const i = lugares.push(l) - 1;
    for (const f of formas) {
      const k = sinAcentos(f);
      const ya = porForma.get(k);
      // Dos ciudades con el mismo nombre: manda la que tiene algo abierto (nunca se niega por error).
      if (ya === undefined || (!lugares[ya]!.servicios.length && l.servicios.length))
        porForma.set(k, i);
    }
  };
  const estados = new Map<string, Lugar>();
  for (const z of mapa.zonas) {
    if (DE_PRUEBAS.test(z.nombre)) continue;
    const servicios =
      mapa.abiertas.find(
        (c) => c.pais.toUpperCase() === z.pais.toUpperCase() && c.nombre === z.nombre,
      )?.servicios ?? [];
    poner({ nombre: z.nombre, servicios }, formasDe(z.nombre));
    const codigo = z.pais.toUpperCase() === 'VE' ? estadoDeZona(z) : null;
    if (!codigo) continue;
    const e = estados.get(codigo) ?? { nombre: nombreEstado(codigo), servicios: [], ciudades: [] };
    e.servicios = [
      ...e.servicios,
      ...servicios.filter((s) => !e.servicios.some((x) => x.id === s.id)),
    ];
    if (servicios.some((s) => VIAJES.has(s.id))) e.ciudades!.push(z.nombre);
    estados.set(codigo, e);
  }
  // Mérida es ciudad y estado: la ciudad manda.
  for (const e of estados.values()) if (!porForma.has(sinAcentos(e.nombre))) poner(e, [e.nombre]);
  const formas = [...porForma.keys()].sort((a, b) => b.length - a.length);
  return {
    lugares,
    porForma,
    busca: formas.length
      ? new RegExp(`(?<![a-z0-9@])(?:${formas.map(escapar).join('|')})(?![a-z0-9@])`, 'g')
      : null,
  };
}

const indices = new WeakMap<MapaDeCiudades, Indice>();
const indiceDe = (m: MapaDeCiudades) => {
  const ya = indices.get(m) ?? indexar(m);
  indices.set(m, ya);
  return ya;
};

// En la frase ya sin acentos cada lugar va como «@3@».
const L = '@\\d+@';
const ADV =
  '(?:(?:todavia|aun|por ahora|hoy|ya|ahora|si|tambien|actualmente|de momento|en este momento|still|yet|currently|now|already|also),? )*';
const SUJ = `(?:${L}|divoox|el servicio|la ciudad|la plataforma|la app|tu ciudad|tu zona|esa ciudad|esa zona|alla|ahi|the service|the city|your city|that city)`;
const ABIERTA =
  '(?:abiert[oa]s?|operando|operativ[oa]s?|activ[oa]s?|disponibles?|habilitad[oa]s?|lanzad[oa]s?|funcionando|en servicio|entre (?:las|ellas)|en la lista)';
const CERCA = `(?:${L}|alla|aca|ahi|tu ciudad|tu zona|esa ciudad|esa zona)`;
const SERVICIO = '(?:motos?|carros?|comida|envios|carga|motocarga|camiones)';

/** Niega que ahí funcione. */
const NIEGA = [
  '\\bno (?:hay|tenemos|tiene|tienen|cuenta con|contamos con|ofrecemos|existe) (?:\\w+ ){0,2}?(?:servicios?|cobertura|operacion(?:es)?)\\b',
  `${L}[^.]{0,30} sin servicio\\b`,
  `${SUJ},? (?:\\w+,? ){0,3}?no (?:esta|estan|se encuentra) (?:\\w+ ){0,3}?${ABIERTA}`,
  `${SUJ},? (?:\\w+,? ){0,3}?no es una (?:ciudad|zona) (?:con|activa|abierta)`,
  `\\bno estamos (?:\\w+ ){0,3}?(?:en ${L}|${ABIERTA})`,
  `(?:divoox|el servicio|la plataforma|la app),? ${ADV}no (?:esta|opera|funciona|llega|abre) (?:\\w+ ){0,2}?(?:en|a|por) ${CERCA}`,
  `${SUJ},? (?:\\w+,? ){0,3}?no (?:ha|han) (?:abierto|llegado|arrancado|empezado|lanzado|iniciado)`,
  '\\bno hemos (?:abierto|llegado|arrancado|empezado|lanzado)',
  '\\b(?:todavia|aun) no (?:llegamos|operamos|funcionamos|abrimos|arrancamos)',
  `(?:divoox|el servicio) (?:arranca|abre|empieza|llega) (?:en ${L} )?(?:el|en|para el) (?:\\w+ )?\\d`,
  '\\b(?:no|not have|doesn t have|don t have|without) (?:\\w+ ){0,2}?(?:service|coverage)\\b',
  `(?:${SUJ}|\\bwe) (?:\\w+ )?(?:is not|isn t|are not|aren t|has not|hasn t|have not|haven t) (?:\\w+ ){0,2}?(?:available|open|opened|operating|active|live|launched|started|arrived)`,
  `(?:${SUJ}|\\bwe) (?:does not|doesn t|do not|don t) (?:\\w+ )?(?:operate|work|cover|serve)`,
].map((r) => new RegExp(r));

/** Habla de ella como de algo que está por abrir. */
const POR_ABRIR = [
  '\\b(?:cuando|apenas|en cuanto|hasta que|a que|el dia que) (?:ya )?(?:abramos|lleguemos|arranquemos|empecemos|tengamos servicio|haya servicio)\\b',
  `\\b(?:cuando|apenas|en cuanto|hasta que|a que|el dia que) (?:divoox|el servicio|la app|la plataforma|${L}) (?:ya )?(?:abra|llegue|arranque|empiece|funcione|opere|tenga servicio|este ${ABIERTA})`,
  `\\b(?:cuando|apenas|en cuanto|hasta que|a que|el dia que) (?:ya )?(?:abra|llegue|arranque|empiece)(?: divoox| el servicio)?(?: en| a| por)? ${CERCA}`,
  `\\b(?:when|once|as soon as|until) (?:we|divoox|the service|it|${L}) (?:\\w+ )?(?:opens?|arrives?|launch(?:es)?|starts?|gets? there|reach(?:es)?)\\b`,
].map((r) => new RegExp(r));
const AVISAME = /avisame cuando llegue|notify me when it arrives/;
/** «Todavía no hay carreras en Valencia»; «ahora mismo no hay pedidos cerca» es otra cosa. */
const SIN_CARRERAS =
  /\b(?:todavia|aun) no (?:hay|tenemos) (?:carreras|viajes|clientes|pedidos|solicitudes)\b/;
const DE_ESTE_RATO = /\b(?:cerca|en este momento|ahora mismo|a esta hora)\b/;
/** Lo que colgaba de la frase falsa («por eso no te salen carreras», «con ese botón…», «Todavía no, Ana.»). */
const COLGABA = [
  /\b(?:por eso|eso significa)\b.*\bno (?:te|les?) (?:llega|sale|suena|cae|aparece|va a (?:sonar|llegar|salir|mandar|mostrar))/,
  /\b(?:ese|el) (?:aviso|boton)\b|\bactivarl[oa]\b/,
  /\b(?:nuevas ciudades|ciudad nueva|una ciudad arranca|apertura de ciudades)\b/,
  /^\W*(?:todavia|aun) no\b.{0,25}$/,
];
const CONDICION = /(?:^|[\s,;:(¿])(?:si|aunque|if|even if|although) /;

/** «Divoox está arrancando en El Vigía y Tucaní»: la lista vieja, como si no hubiera más. */
const LISTA_CORTA = new RegExp(
  `(?:arranc\\w+|operando|solo|unicamente|por ahora(?: es)?|starting|operating|only)(?: \\w+){0,2}? (?:en |in )?(${L}(?:(?:,| y| e| and| en| in|\\(|\\)|\\s)+${L})*)`,
);
const NO_ES_TODO = /\b(?:entre otras|por ejemplo|tambien|y mas|among others|for example|also)\b/;

/** Dice que ahí ya funciona. */
const AFIRMA = [
  `\\b(?:hay|tenemos|tiene|tienen|cuenta con) (?:\\w+ ){0,2}?(?:servicios?|carreras|viajes|${SERVICIO})\\b`,
  `${SUJ},? ${ADV}(?:esta|estan) (?:\\w+ )?${ABIERTA}`,
  `\\bestamos (?:\\w+ ){0,2}?en ${L}`,
  `\\b(?:funciona|funcionan|opera|operan|operamos|funcionamos)\\b`,
  '\\bpuedes (?:\\w+ )?(?:pedir|usar|trabajar|conectarte|recibir|mandar|enviar)\\b',
  '\\b(?:is|are) (?:\\w+ )?(?:available|open|operating|active|live)\\b',
  '\\byou can (?:\\w+ )?(?:order|request|use|work|receive|send)\\b',
].map((r) => new RegExp(r));

const PALABRAS: [string, RegExp][] = [
  ['moto', /\bmotos?\b/],
  ['carro', /\bcarros?\b/],
  ['comida', /\bcomida\b|\bfood\b/],
  ['envios', /\benvios\b/],
  ['camiones', /\bcamiones\b|\btrucks\b/],
  ['motocarga', /\bmotocarga\b/],
];
const serviciosNombrados = (frase: string, original: string) => [
  ...PALABRAS.filter(([, r]) => r.test(frase)).map(([id]) => id),
  // «Carga» es el servicio; «te carga el saldo», no.
  ...(/\bCarga\b/.test(original) ? ['carga'] : []),
];
/** La frase niega UN servicio («todavía no hay Envíos en Valencia»), no la ciudad. */
const UN_SERVICIO = new RegExp(
  `servicio de ${SERVICIO}|\\b${SERVICIO}(?: y ${SERVICIO})?,? ${ADV}no\\b|\\bno (?:hay|tenemos|tiene|funciona|funcionan) (?:el |la |los )?${SERVICIO}\\b`,
);

const NIEGA_ZH =
  /(?:还没|還沒|尚未|没有|沒有|暂未|暫未|未)(?:有|被)?.{0,6}(?:开通|開通|服务|服務|运营|營運|开放|開放|上线|上線)/;

/** Solo lo que puede hablar de dónde funciona se mira (lo demás no lee ni la memoria). */
const PUEDE_SER =
  /servicio|cobertura|abr|abiert|arranc|oper|funcion|lleg|disponib|activ|estamos|puedes|tenemos|\bhay\b|servic|open|available|launch|coverage|you can|[没沒未]/;

const enLista = (xs: string[], idioma: IdiomaCamila) =>
  xs.length < 2
    ? (xs[0] ?? '')
    : `${xs.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${xs.at(-1)}`;

const LA_APP_TE_DICE = {
  es: 'La app te muestra lo que hay en tu dirección y, si todavía no llegamos, te ofrece «Avísame cuando llegue».',
  en: 'The app shows what is available at your address and, if we are not there yet, offers “Notify me when it arrives.”',
  zh: '应用会显示您所在地址可用的服务。',
};
const VARIAS_CIUDADES = {
  es: 'Hoy estamos en varias ciudades y la app te muestra lo que hay en tu dirección.',
  en: 'We are in several cities today, and the app shows what is available at your address.',
  zh: '我们已在多个城市提供服务，应用会显示您所在地址可用的服务。',
};

/** Lo que dice la base de ese lugar, en una frase. */
function laVerdad(l: Lugar, idioma: IdiomaCamila, zh: boolean): string {
  if (!l.servicios.length) return zh ? LA_APP_TE_DICE.zh : LA_APP_TE_DICE[idioma];
  if (l.ciudades?.length) {
    if (zh) return `在 ${l.nombre}，我们已在 ${l.ciudades.join('、')} 提供服务。`;
    return idioma === 'en'
      ? `In ${l.nombre} we are already in ${enLista(l.ciudades, 'en')}.`
      : `En ${l.nombre} ya estamos en ${enLista(l.ciudades, 'es')}.`;
  }
  const lista = l.servicios.map((s) => (idioma === 'en' || zh ? s.en : s.es));
  if (zh) return `${l.nombre} 目前可用的服务：${lista.join('、')}。`;
  const junta = enLista(lista, idioma);
  if (idioma === 'en')
    return conViajes(l)
      ? `In ${l.nombre} you can already use ${junta}.`
      : `For now, in ${l.nombre} you can use ${junta}.`;
  const funciona = lista.length > 1 ? 'funcionan' : 'funciona';
  return conViajes(l)
    ? `En ${l.nombre} ya ${funciona} ${junta}.`
    : `Por ahora, en ${l.nombre} ${funciona} ${junta}.`;
}

type Mirada =
  | { que: 'bien' }
  /** Falsa: se cambia por lo que dice la base de ese lugar (sin lugar, la frase general). */
  | { que: 'falsa'; lugar: Lugar | null }
  /** No nombra lugar: cae solo si otra frase del mensaje era falsa. */
  | { que: 'arrastre' };

const BIEN: Mirada = { que: 'bien' };

function mirar(frase: string, ix: Indice, suya: Lugar | null, previo: Lugar | null): Mirada {
  let t = sinAcentos(frase);
  if (ix.busca)
    t = t.replace(ix.busca, (f) => {
      const i = ix.porForma.get(f);
      return i === undefined ? f : `@${i}@`;
    });
  // «Valencia, Carabobo» y «Valencia (Carabobo)» son un solo lugar: el primero.
  const estado = (i: string) => Boolean(ix.lugares[Number(i)]?.ciudades);
  t = t.replace(/@(\d+)@(?:, | \(|, estado |, en )@(\d+)@\)?/g, (todo, a: string, b: string) =>
    !estado(a) && estado(b) ? `@${a}@` : todo,
  );
  const lugaresDe = (x: string) =>
    [...new Set([...x.matchAll(/@(\d+)@/g)].map((m) => Number(m[1])))].map((i) => ix.lugares[i]!);

  if (NIEGA_ZH.test(t)) {
    const l = lugaresDe(t).find((x) => x.servicios.length);
    return l ? { que: 'falsa', lugar: l } : BIEN;
  }

  const nombrados = serviciosNombrados(t, frase);
  // 1. La lista vieja, dicha como si no hubiera más ciudades.
  const corta = LISTA_CORTA.exec(t);
  let listaVieja = false;
  if (corta && !NO_ES_TODO.test(t) && !nombrados.length) {
    const dichas = lugaresDe(corta[1]!).filter((l) => !l.ciudades);
    const abiertas = ix.lugares.filter((l) => !l.ciudades && conViajes(l)).length;
    const sola = /\b(?:solo|unicamente|por ahora|only)\b/.test(corta[0]!);
    if ((dichas.length > 1 || (sola && dichas.length)) && abiertas > dichas.length) {
      listaVieja = true;
      t = t.replace(corta[0]!, ' ');
    }
  }
  const lugares = lugaresDe(t);
  const deAqui = /\b(?:tu|esa) (?:ciudad|zona)\b|\byour city\b/.test(t);
  const deAlla = /\b(?:alla|ahi)\b/.test(t);
  const condicion = CONDICION.test(` ${t}`);

  const niega = NIEGA.some((r) => r.test(t));
  const porAbrir = POR_ABRIR.some((r) => r.test(t));
  const avisame = AVISAME.test(t);
  const sinCarreras = SIN_CARRERAS.test(t) && !DE_ESTE_RATO.test(t);

  if (niega || porAbrir || avisame || sinCarreras) {
    if (lugares.length) {
      if (UN_SERVICIO.test(t)) {
        const falsa = lugares.find((l) => l.servicios.some((s) => nombrados.includes(s.id)));
        return falsa ? { que: 'falsa', lugar: falsa } : BIEN;
      }
      // Donde solo hay Camiones, negar «el servicio» se precisa; «cuando abramos» sigue siendo verdad.
      const falsa = lugares.find((l) => (niega ? l.servicios.length > 0 : conViajes(l)));
      if (falsa) return { que: 'falsa', lugar: falsa };
      return listaVieja ? { que: 'falsa', lugar: lugares[0]! } : BIEN;
    }
    if (listaVieja) return { que: 'falsa', lugar: suya };
    if (UN_SERVICIO.test(t)) return BIEN;
    // «Tu ciudad» es la de su cuenta; «allá», la que se venía nombrando. Una condición no afirma nada.
    const l = deAqui ? suya : deAlla ? (previo ?? suya) : null;
    if (l && conViajes(l) && !condicion && (niega || porAbrir)) return { que: 'falsa', lugar: l };
    return { que: 'arrastre' };
  }
  if (listaVieja) return { que: 'falsa', lugar: lugares.find(conViajes) ?? suya };
  if (COLGABA.some((r) => r.test(t.trim()))) return { que: 'arrastre' };

  // 2. Afirma algo que la base no tiene.
  if (
    condicion ||
    /[?¿]/.test(t) ||
    /\b(?:no|tampoco|cuando(?! quieras)|not|when(?!ever))\b/.test(t)
  )
    return BIEN;
  const enCuestion = lugares.length ? lugares : deAqui && suya ? [suya] : [];
  if (!enCuestion.length || !AFIRMA.some((r) => r.test(t))) return BIEN;
  const falsa = enCuestion.find((l) =>
    nombrados.length
      ? nombrados.some((id) => !l.servicios.some((s) => s.id === id))
      : !conViajes(l),
  );
  return falsa ? { que: 'falsa', lugar: falsa } : BIEN;
}

/** Las frases con lo que las separa, para que lo que no se toca quede igual. */
const FRASES = /[^\n]+?(?:[.!?…]+["»”)]*(?=\s|$)|[。！？]|(?=\n)|$)[^\S\n]*|\n+/g;
const VINETA = /^\s*(?:(?:[-•*]|\d{1,2}[.)])\s+)?/;

/** El trabajo, sin base: el mapa ya leído. Pura. */
export function comprobarConMapa(
  texto: string,
  mapa: MapaDeCiudades,
  idioma: IdiomaCamila,
  zonaDeLaCuenta: string | null,
): Comprobacion {
  if (!texto || !PUEDE_SER.test(sinAcentos(texto))) return { texto, cambio: false };
  const ix = indiceDe(mapa);
  const zona = mapa.zonas.find((z) => z.id === zonaDeLaCuenta);
  const deLaZona = zona ? ix.porForma.get(sinAcentos(zona.nombre)) : undefined;
  const suya = deLaZona === undefined ? null : ix.lugares[deLaZona]!;
  const partes = (texto.match(FRASES) ?? []).filter(Boolean);
  let previo: Lugar | null = null;
  const miradas = partes.map((p) => {
    const m = p.trim() ? mirar(p, ix, suya, previo) : BIEN;
    const dicho = ix.busca ? sinAcentos(p).match(ix.busca)?.at(-1) : undefined;
    if (m.que === 'falsa' && m.lugar) previo = m.lugar;
    else if (dicho) previo = ix.lugares[ix.porForma.get(dicho)!] ?? previo;
    return m;
  });
  const falsas = miradas.filter((m) => m.que === 'falsa');
  if (!falsas.length) return { texto, cambio: false };
  const zh = esChino(texto);
  // Con la ciudad abierta de verdad, «cuando abramos, te avisamos» ya no tiene sentido.
  const arrastra = falsas.some((m) => m.lugar && conViajes(m.lugar));
  const dichas = new Set<string>();
  let sale = '';
  // La frase que se quita se lleva su renglón: el que sigue ocupa su lugar.
  const saltos = new Set<number>();
  const quitar = (i: number) => {
    if (/^\n/.test(partes[i + 1] ?? '') && (!sale || sale.endsWith('\n'))) saltos.add(i + 1);
  };
  partes.forEach((p, i) => {
    if (saltos.has(i)) return;
    const m = miradas[i]!;
    if (m.que === 'bien' || (m.que === 'arrastre' && !arrastra)) {
      sale += p;
      return;
    }
    if (m.que === 'arrastre') return quitar(i);
    const otra = falsas.find((x) => x.lugar?.servicios.length)?.lugar ?? null;
    // La frase neutra sobra si otra del mensaje ya dice lo que hay en su ciudad.
    const lugar = m.lugar?.servicios.length ? m.lugar : (otra ?? m.lugar);
    const dice = lugar
      ? laVerdad(lugar, idioma, zh)
      : zh
        ? VARIAS_CIUDADES.zh
        : VARIAS_CIUDADES[idioma];
    if (dichas.has(dice)) return quitar(i);
    dichas.add(dice);
    sale += `${VINETA.exec(p)?.[0] ?? ''}${dice}${/\s*$/.exec(p)?.[0] ?? ''}`;
  });
  return {
    texto: sale
      .replace(/[^\S\n]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    cambio: true,
  };
}

/**
 * La barrera: lee el mapa (diez minutos en memoria) y corrige. Si la base no se puede leer, la frase que
 * niega se cambia por la que ni afirma ni niega, y el fallo queda en el registro.
 */
export async function comprobarCiudades(
  db: D1Database,
  env: Pick<Env, 'SITIO_URL'>,
  texto: string,
  idioma: IdiomaCamila,
  zonaDeLaCuenta: string | null,
): Promise<string> {
  if (!texto || !PUEDE_SER.test(sinAcentos(texto))) return texto;
  try {
    const r = comprobarConMapa(texto, await leerMapaDeCiudades(db, env), idioma, zonaDeLaCuenta);
    if (r.cambio)
      console.warn('camila/ciudadComprobada: una frase contradecía la base y se cambió');
    return r.texto;
  } catch (e) {
    console.error('camila/ciudadComprobada: no se pudo leer las ciudades', e);
    return sinDato(texto, idioma);
  }
}

/** Sin la base: toda frase que niegue o anuncie una ciudad con nombre se cambia por la neutra. */
export function sinDato(texto: string, idioma: IdiomaCamila): string {
  let dicha = false;
  let cambio = false;
  const sale = (texto.match(FRASES) ?? [])
    .map((p) => {
      const marcada = sinAcentos(
        p.replace(
          /(?<=\b(?:en|En|a|por|in|In) )[A-ZÁÉÍÓÚÑ][\p{L}]+(?: [A-ZÁÉÍÓÚÑ][\p{L}]+)*/gu,
          '@0@',
        ),
      ).replace(/^(\s*)[a-zñ]+(?= (?:todavia|aun) no)/, '$1@0@');
      const falsa =
        !CONDICION.test(` ${marcada}`) &&
        /@0@|tu ciudad|your city/.test(marcada) &&
        [...NIEGA, ...POR_ABRIR].some((r) => r.test(marcada));
      if (!falsa) return p;
      cambio = true;
      if (dicha) return '';
      dicha = true;
      return `${LA_APP_TE_DICE[idioma]}${/\s*$/.exec(p)?.[0] ?? ''}`;
    })
    .join('');
  return cambio ? sale.trim() : texto;
}
