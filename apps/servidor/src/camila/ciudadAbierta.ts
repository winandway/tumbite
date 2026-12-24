import { ZONA_REAL_SQL } from '../cuentaPais';
import type { Env } from '../env';
import { type CiudadAbierta, ciudadesAbiertas } from './dondeFunciona';
import type { Contexto } from './herramientas';
import { esChino } from './idioma';
import type { MensajeHilo } from './memoria';

/**
 * C-CAMILA-CIUDADES-DE-LA-BASE, guardián de salida (24 dic 2026, Gerencia: con Valencia abierta en la
 * base y la instrucción de no negarla, Camila le repitió a un conductor de allá lo que ella misma había
 * contestado cuatro días antes) — todos los países; español, inglés y chino.
 *
 * Lo principal es el historial: al modelo no le llega ninguna respuesta vieja nuestra que niegue una
 * ciudad abierta (`corregirHistorial`; en la base no se toca nada). Detrás va una red: si aun así el
 * modelo la niega, esa oración se cambia por la verdad de la base (`sinNegarCiudades`).
 *
 * Reglas, para que nunca borre algo importante:
 *  1. NUNCA se cambia el mensaje entero: solo la oración que niega. Lo demás sale igual, letra por letra.
 *  2. Una oración niega solo si dice EL LUGAR (una ciudad abierta, «tu ciudad», «allá», «aquí») y, pegado
 *     a él, que no está abierto, que Divoox no ha llegado o que no hay servicio de Divoox. «No hay viajes en
 *     tu historial», «no salen carreras porque…» o «no hay servicio de grúa en Valencia» no son eso.
 *  3. Ante la duda no salta: preguntas, condiciones («si todavía no llegamos…»), lo que va entre comillas,
 *     lo que alguien dijo, y todo lo que siga a la negación y no se reconozca («…por la lluvia»).
 * NO escribir aquí nombres de ciudades: salen de la base.
 */
export type Mirada = {
  /** Las ciudades con algo abierto hoy. */
  ciudades: CiudadAbierta[];
  /** Ciudades de la base que hoy no tienen nada abierto (en minúsculas y sin acentos). */
  cerradas: string[];
  /** La ciudad de la cuenta, si se sabe cuál es y tiene algo abierto. */
  suya: CiudadAbierta | null;
  /** La cuenta es de una zona que hoy no está abierta: «tu ciudad» es esa, no la que se nombró. */
  otraZona?: boolean;
};

/** Minúsculas, sin acentos ni signos; deja los caracteres chinos. */
const llano = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, ' ')
    .trim();

/** «Puerto Ordaz y San Félix · Ciudad Guayana» también se nombra por cualquiera de sus partes. */
const alias = (nombre: string) => [
  ...new Set(
    [nombre, ...nombre.split(/ y |[^\p{L}\p{N}'’ ]+/u)]
      .map(llano)
      .filter((x, i) => x.length > (i ? 3 : 2)),
  ),
];

/** Dónde está `nombre` en `texto`, por palabra entera (en chino los nombres van pegados). */
function posicion(texto: string, nombre: string): number {
  for (let i = texto.indexOf(nombre); i >= 0; i = texto.indexOf(nombre, i + 1))
    if (!/[a-z0-9]/.test(texto.charAt(i - 1)) && !/[a-z0-9]/.test(texto.charAt(i + nombre.length)))
      return i;
  return -1;
}

let paises: Map<string, string> | null = null;
/** «Valencia, España»: es otra ciudad, aunque se llame igual. Mira lo que va justo después del nombre. */
function otroPais(sigue: string, pais: string): boolean {
  if (!paises) {
    paises = new Map();
    const letras = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
    for (const idioma of ['es', 'en', 'zh']) {
      const nombre = new Intl.DisplayNames([idioma], { type: 'region', fallback: 'none' });
      for (const x of letras)
        for (const y of letras) {
          const n = nombre.of(x + y);
          if (n) paises.set(llano(n), x + y);
        }
    }
  }
  const resto = sigue.trim().replace(/^(de|en|in) /, '');
  for (const [nombre, codigo] of paises)
    if (codigo !== pais.toUpperCase() && posicion(resto, nombre) === 0) return true;
  return false;
}

type Nombrada = { ciudad: CiudadAbierta; en: number; fin: number };
/** Las ciudades abiertas que nombra un texto llano, en orden. De dos con el mismo nombre, la suya. */
function nombradas(texto: string, m: Mirada): Nombrada[] {
  const vistas: Nombrada[] = [];
  for (const ciudad of m.suya ? [m.suya, ...m.ciudades] : m.ciudades)
    for (const a of alias(ciudad.nombre)) {
      const en = posicion(texto, a);
      const fin = en + a.length;
      if (en >= 0 && !vistas.some((v) => en < v.fin && fin > v.en))
        vistas.push({ ciudad, en, fin });
    }
  return vistas.sort((x, y) => x.en - y.en);
}

/** «Valencia, España»: las ciudades abiertas que aquí son otra del mismo nombre pasan a cerradas. */
function sinHomonimas(textos: string[], m: Mirada): Mirada {
  const deOtroPais = (c: CiudadAbierta) =>
    textos.some((t) =>
      alias(c.nombre).some((a) => {
        const en = posicion(t, a);
        return en >= 0 && otroPais(t.slice(en + a.length), c.pais);
      }),
    );
  const fuera = m.ciudades.filter(deOtroPais);
  if (!fuera.length) return m;
  return {
    ciudades: m.ciudades.filter((c) => !fuera.includes(c)),
    cerradas: [...m.cerradas, ...fuera.flatMap((c) => alias(c.nombre))],
    suya: m.suya && deOtroPais(m.suya) ? null : m.suya,
    otraZona: m.otraZona,
  };
}

const NO_SON_CIUDADES =
  /^(divoox|google|play|whatsapp|camila|driver|dios|soporte|app|store|internet)\b/;
/** Nombró otro lugar que no está abierto: uno de la base, o uno con mayúscula tras «en», «de»… */
function nombraOtroLugar(dicho: string, m: Mirada) {
  const t = llano(dicho);
  if (m.cerradas.some((n) => posicion(t, n) >= 0)) return true;
  for (const x of dicho.matchAll(
    /\b(?:en|de|desde|a|hacia|para|in|from|at|to) (?:la |el |los |las )?(\p{Lu}\p{L}+)/gu,
  )) {
    const lugar = llano(x[1] ?? '');
    const abierta = m.ciudades.some((c) =>
      alias(c.nombre).some((a) => a.split(' ').includes(lugar)),
    );
    if (!abierta && !NO_SON_CIUDADES.test(lugar) && !otroPais(lugar, '')) return true;
  }
  return false;
}

// ───────────────────────── El lugar, marcado ─────────────────────────
//
// Cada oración se pasa a una forma corta donde el lugar es una marca: `@3` = la ciudad 3 de la lista,
// `~3` = «en» esa ciudad, `@3_5` = las dos; `u` = «tu ciudad», `h` = «ahí, allá, aquí, esa ciudad».

const citas = /«[^»]*»|“[^”]*”|"[^"]*"/g;
const pausas = /[,，、:\uff1a()（）;；—–]/;
/** El «sí» de afirmar: sin acento parecería una condición. */
const SI_AFIRMA = /(?<!\p{L})sí(?!\p{L})/giu;
/** Lo que solo dice «todavía»: no cambia lo que se afirma. */
const RELLENO =
  /\b(todavia|aun|ya|ahora|por el momento|por ahora|de momento|en este momento|actualmente|lamentablemente|oficialmente|yet|currently|right now|at the moment|for now|still|unfortunately)\b|目前|现在|暂时|正式|还(?=没|未|不|无)|尚(?=未)|暂(?=未|无|不)/g;

const CAMBIOS: readonly (readonly [RegExp, string])[] = [
  [/ +/g, ' '],
  [/\b(is|are|has|have|do|does)n t\b/g, '$1 not'],
  [/\bwe re\b/g, 'we are'],
  [/\bwe ve\b/g, 'we have'],
  [/\bwe ll\b/g, 'we will'],
  // «La ciudad de X» es X.
  [/\b(la |the )?(ciudad|city) (de |of )?(?=@)/g, ''],
  [/\b(tu|su|your) (ciudad|zona|area|city)\b|[你您](所在)?的?(城市|地区)/g, ' @u '],
  [/ +/g, ' '],
  [/\b(esa|esta|la|that|this|the) (ciudad|zona|area|city)\b/g, '@h'],
  [/\b(en|in) (?=@)|在 *(?=@)/g, '~'],
  [/~@/g, '~'],
  [/\b(ahi|alla|alli|aqui|here)\b|\bthere\b(?! (is|are|s|was)\b)|[那这][里边]/g, ' ~h '],
  [RELLENO, ' '],
  [/ +/g, ' '],
  [/( ,)+/g, ' ,'],
  [/^[ ,]+|[ ,]+$/g, ''],
  // «Aquí en X» es X, y «X y Z» van juntas.
  [/~h (?=~)/g, ''],
];
const JUNTAS = /([@~][\d_]+) (?:y|e|o|ni|and|or|和) [@~]([\d_]+)/;
const LISTA = /([@~][\d_]+) , [@~](\d+_[\d_]+)/;

/** La oración con sus lugares marcados. */
function marcar(frase: string, m: Mirada): string {
  let t = frase.replace(SI_AFIRMA, ' ').split(pausas).map(llano).filter(Boolean).join(' , ');
  const nombres = m.ciudades
    .flatMap((c, i) => alias(c.nombre).map((a) => [a, i, c === m.suya] as const))
    .sort((x, y) => y[0].length - x[0].length || Number(y[2]) - Number(x[2]));
  for (const [nombre, i] of nombres)
    for (let en = posicion(t, nombre); en >= 0; en = posicion(t, nombre))
      t = `${t.slice(0, en)} @${i} ${t.slice(en + nombre.length)}`;
  for (const [re, por] of CAMBIOS) t = t.replace(re, por);
  for (const re of [JUNTAS, LISTA]) while (re.test(t)) t = t.replace(re, '$1_$2');
  return t.trim();
}

// ───────────────────────── Cómo se niega una ciudad ─────────────────────────

type Forma = {
  re: RegExp;
  /** Tiene que empezar una idea: «el grupo de X no está activo» no habla de X. */
  ini?: true;
  /** Dice «servicio» a secas: no vale si se venía hablando de un «servicio de <algo>». */
  servicio?: true;
  /** Promete abrir: puede seguir «te avisamos». */
  espera?: true;
  /** Solo si nombra la ciudad: con «tu ciudad» o «allá» no salta. */
  nombrada?: true;
};
const FORMAS: readonly Forma[] = [
  // Español. «X no está abierta», «X sigue cerrada», «X no tiene servicio».
  {
    re: /@\w+ no (?:esta|estan|se encuentra|aparece) (?:abiert[ao]s?|activ[ao]s?|activad[ao]s?|disponibles?|habilitad[ao]s?|operativ[ao]s?|cubiert[ao]s?|funcionando|operando|en servicio|en operacion)\b/g,
    ini: true,
  },
  {
    re: /@\w+ (?:esta|estan|sigue|siguen|permanece) (?:cerrad[ao]s?|sin abrir|por abrir|sin servicio|sin cobertura)\b/g,
    ini: true,
  },
  {
    re: /@\w+ no (?:forma parte de|es parte de|esta entre) (?:las|nuestras) ciudades(?: (?:donde (?:operamos|estamos|funcionamos)|abiertas|activas|disponibles))?\b/g,
    ini: true,
  },
  {
    re: /@\w+ no (?:tiene|cuenta con) (?:el |ningun )?(?:servicio|cobertura)(?: (?:activo|disponible|de divoox))?\b/g,
    ini: true,
    servicio: true,
  },
  { re: /@\w+ no ha (?:abierto|arrancado|empezado|iniciado|comenzado)\b/g, ini: true },
  // «En X no hay servicio», «no hay servicio en X».
  {
    re: /~\w+(?: ,)? no (?:hay|tenemos|existe|contamos con|ofrecemos|damos|prestamos) (?:ningun )?(?:servicios?|cobertura|operaciones|divoox)(?: (?:activo|disponible|de divoox))?\b/g,
    ini: true,
    servicio: true,
  },
  {
    re: /\bno (?:hay|tenemos|existe|contamos con|ofrecemos|damos|prestamos) (?:ningun )?(?:servicios?|cobertura|operaciones|divoox)(?: (?:activo|disponible|de divoox))? ~\w+/g,
    servicio: true,
  },
  // «Divoox no ha llegado a X», «el servicio no está disponible en X».
  {
    re: /\b(?:divoox|servicio|operacion) no (?:esta (?:abierto|activo|activado|disponible|habilitado|operativo|funcionando|operando|en servicio)|ha (?:llegado|abierto|arrancado|empezado|iniciado|comenzado)|funciona|opera|llega)(?: operaciones)? (?:~|(?:a|hasta) [@~])\w+/g,
    servicio: true,
  },
  {
    re: /\b(?:divoox|servicio|operacion) ~\w+ no (?:esta (?:abierto|activo|activado|disponible|habilitado|operativo|funcionando|operando)|ha (?:llegado|abierto|arrancado|empezado|iniciado|comenzado)|funciona|opera)\b/g,
    servicio: true,
  },
  {
    re: /~\w+(?: ,)? (?:divoox|(?:el|nuestro) servicio) no (?:esta (?:abierto|activo|activado|disponible|habilitado|operativo|funcionando|operando)|ha (?:llegado|abierto|arrancado|empezado|iniciado|comenzado)|funciona|opera)\b/g,
    ini: true,
    servicio: true,
  },
  // «No estamos en X», «en X no operamos».
  {
    re: /\bno (?:estamos|operamos|funcionamos|trabajamos|llegamos|abrimos|arrancamos|hemos (?:llegado|abierto|arrancado|empezado|iniciado|comenzado))(?: (?:abiertos|activos|disponibles|presentes|operando|funcionando|trabajando|operaciones|servicio))? (?:~|@|(?:a|hasta) [@~])\w+/g,
  },
  {
    re: /~\w+(?: ,)? no (?:estamos|operamos|funcionamos|trabajamos|abrimos|arrancamos|hemos (?:llegado|abierto|arrancado|empezado|iniciado|comenzado))(?: (?:abiertos|activos|disponibles|presentes|operando|funcionando|trabajando|operaciones))?\b/g,
    ini: true,
  },
  { re: /\ba @\w+(?: ,)? no (?:llegamos|hemos llegado)\b/g },
  // Prometer que se va a abrir también es negarla.
  {
    re: /\b(?:cuando|apenas|en cuanto|una vez que|tan pronto|tan pronto como|hasta que) (?:abramos|lleguemos|arranquemos|iniciemos|empecemos|comencemos|estemos)(?: (?:abiertos|activos|disponibles|operaciones|divoox))? (?:~|@|a [@~])\w+/g,
    espera: true,
  },
  {
    re: /\b(?:cuando|apenas|en cuanto|una vez que|tan pronto|tan pronto como|hasta que) (?:@\w+ (?:abra|arranque|este (?:abierta|activa|disponible|habilitada))|(?:divoox|el servicio) (?:llegue a [@~]|(?:abra|arranque|este (?:abierto|activo|disponible)) ~)\w+)/g,
    espera: true,
  },
  { re: /(?:muy pronto|pronto|proximamente) ~\w+/g, ini: true },
  {
    re: /\b(?:abriremos|arrancaremos|vamos a abrir|estamos por abrir|(?:pronto|proximamente) (?:abrimos|llegamos|arrancamos|abriremos|llegaremos|estaremos)) (?:pronto )?(?:~|@|a [@~])\w+/g,
  },
  { re: /@\w+ (?:viene despues|es una de las proximas)\b/g, ini: true },
  // Las cuatro que se escapaban: solo con la ciudad dicha por su nombre.
  {
    re: /@\w+ (?:(?:abre|abrira|arranca) (?:muy )?(?:pronto|proximamente)|(?:muy )?(?:pronto|proximamente) (?:abre|abrira))\b/g,
    ini: true,
    nombrada: true,
  },
  {
    re: /~\w+(?: ,)? (?:abrimos|abriremos|arrancamos) (?:muy )?(?:pronto|proximamente)\b/g,
    ini: true,
    nombrada: true,
  },
  { re: /\b(?:abrimos|arrancamos) (?:muy )?pronto ~\w+/g, nombrada: true },
  { re: /\bno (?:hemos|se ha|ha) lanzado(?: divoox)? ~\w+/g, nombrada: true },
  { re: /~\w+(?: ,)? no (?:hemos|se ha|ha) lanzado\b/g, ini: true, nombrada: true },
  {
    re: /\bpreparando (?:el |la |nuestro |nuestra )?(?:lanzamiento|apertura|llegada)(?: de divoox)? (?:~|de @|a @)\w+/g,
    nombrada: true,
  },
  {
    re: /[@~]\w+ (?:(?:esta|sigue|queda|estamos) )?en espera de (?:la |su )?apertura\b/g,
    ini: true,
    nombrada: true,
  },
  { re: /\ben espera de (?:la )?apertura (?:~|de @)\w+/g, nombrada: true },
  // Inglés
  {
    re: /@\w+ (?:is|are|has) not (?:been )?(?:open|opened|available|active|live|operational|covered|launched|started)\b/g,
    ini: true,
  },
  { re: /@\w+ (?:is|are|remains) closed\b/g, ini: true },
  {
    re: /\b(?:no|not have|not offer|not provide)(?: any)?(?: divoox)? (?:services?|coverage)(?: available)? ~\w+/g,
    servicio: true,
  },
  {
    re: /~\w+(?: ,)? (?:there is no|there is not|we have no|we do not have)(?: any| a)?(?: divoox)? (?:services?|coverage)\b/g,
    ini: true,
    servicio: true,
  },
  {
    re: /\bwe (?:are|have|do) not(?: (?:open|opened|available|active|live|launched|arrived|started|operating|operate|serving|serve|cover|reached))? (?:~|@|to @)\w+/g,
  },
  {
    re: /\b(?:divoox|(?:the|our) service) (?:is|has|does) not(?: (?:open|opened|available|active|live|launched|arrived|started|operating|operate|serve|cover|reached))? (?:~|@|to @)\w+/g,
    servicio: true,
  },
  {
    re: /\b(?:when|once|as soon as|until) (?:we|divoox|the service) (?:open|opens|launch|launches|arrive|arrives|start|starts|get) (?:~|@|to @)\w+/g,
    espera: true,
  },
  { re: /\bwe (?:will|are going to) (?:open|launch|arrive) (?:soon )?(?:~|@|to @)\w+/g },
  { re: /(?:coming|opening|launching) soon (?:~|to @)\w+/g, ini: true, nombrada: true },
  {
    re: /@\w+ (?:is )?(?:coming|opening|opens|launching|launches) soon\b/g,
    ini: true,
    nombrada: true,
  },
  { re: /\bpreparing (?:the |our |to )?launch(?: of divoox)? (?:~|@)\w+/g, nombrada: true },
  // Chino (sin espacios)
  {
    re: /@[\d_uh]+(?:的服务|地区)?(?:没有?|未|不)(?:开放|开通|上线|运营|覆盖|营业|启动|推出|提供服务|服务)/g,
  },
  {
    re: /(?:没有?|未|不)(?:~[\d_uh]+(?:开放|开通|上线|运营|营业|启动|推出|提供服务|服务)|(?:进入|覆盖|开通|开放)@[\d_uh]+)/g,
  },
  {
    re: /~[\d_uh]+,?(?:我们|divoox)?(?:没有?|未|不)(?:开放|开通|上线|运营|营业|启动|推出|提供服务|服务)/g,
  },
  { re: /[@~][\d_uh]+(?:不能|无法)使用divoox/g },
  { re: /@[\d_uh]+(?:即将|很快就?会?|马上就?会?)(?:开放|开通|上线)/g, nombrada: true },
  { re: /(?:即将|很快就?会?|马上就?会?)~[\d_uh]+(?:开放|开通|上线)/g, nombrada: true },
];

/** «Divoox está arrancando en X», «solo estamos en X»: deja fuera a la ciudad de quien pregunta. */
const EXCLUYE: readonly RegExp[] = [
  /(?:^|, |\b(?:y|que|porque|divoox|servicio|estamos|esta|we are|divoox is) )(?:arrancando|empezando|comenzando|iniciando|arrancamos|empezamos|comenzamos|starting|launching) (?:solo |only )?~([\d_]+)/,
  /\b(?:solo|solamente|unicamente) (?:estamos|operamos|funcionamos|trabajamos|divoox funciona|funciona|opera)(?: (?:abiertos|activos|disponibles|operando|funcionando))? ~([\d_]+)/,
  /\b(?:estamos|operamos|funcionamos|divoox funciona|divoox esta)(?: (?:abiertos|activos|disponible|disponibles|operando|funcionando))? (?:solo|solamente|unicamente) ~([\d_]+)/,
  /\b(?:we|divoox) (?:are |is )?only (?:are |operate |operates |open |available |operating |work )?~([\d_]+)/,
  /(?:只|仅)~([\d_]+)(?:运营|开放|开通|服务|提供服务)/,
];

/** Empieza una idea. */
const EMPIEZA =
  /(?:^|,|\b(?:que|porque|como|pues|y|pero|entonces|aunque|and|but|because|that|so|since))$/;
/** Ahí termina la negación. Cualquier otra cosa detrás («…por la lluvia», «…de grúa») es otra idea. */
const TERMINA =
  /^(?:$|,|(?:y|e|ni|pero|aunque|asi que|por eso|por lo que|and|but|so)\b|porque (?:divoox|estamos|arranc)|所以|因此|但|不过)/;
const AVISA = /^(?:te|le|les|vas|podras|we|you)\b/;
/** Una condición, o lo que dijo otro: no afirma nada. «Si vives en X, …» sí habla de X. */
const NO_AFIRMA =
  /\b(?:si (?!eres |vives |estas |,)|if |donde |where |no es (?:cierto|verdad|que)|dices|dijiste|dije|dijimos|dijo|dijeron|dice que|sale que|aparece que|said|says)|如果|要是|即使|若|\b(?:hoy|esta noche|a esta hora|today|tonight)\b/;
const OTRO_SERVICIO =
  /\bservicios? (?:de|para) (?!divoox|la app|viajes|transporte|motos?\b|carros?\b|taxi|ustedes)/;

type Dicho = {
  /** Lo que escribió la persona. */
  dicho: string;
  /** Se venía hablando de un «servicio de <algo>» que no es Divoox. */
  otroServicio: boolean;
};

/** La ciudad que no se nombra: `u` = la de la cuenta (o la que dijo); `h` = la que dijo (o la de la cuenta). */
function sinNombrar(marca: 'u' | 'h', dicho: string, m: Mirada): CiudadAbierta | null {
  if (nombraOtroLugar(dicho, m)) return null;
  const dicha = nombradas(llano(dicho), m).at(-1)?.ciudad ?? null;
  if (marca === 'h') return dicha ?? m.suya;
  return m.suya ?? (m.otraZona ? null : dicha);
}

const MARCA = /[@~]([\d_]+|[uh](?![a-z]))/;
/** Las ciudades de una marca; vacío si no se sabe cuál es. */
function deLaMarca(texto: string, dicho: string, m: Mirada): CiudadAbierta[] {
  const marca = MARCA.exec(texto)?.[1] ?? '';
  if (marca === 'u' || marca === 'h')
    return [sinNombrar(marca, dicho, m)].filter((c) => c !== null);
  return marca
    .split('_')
    .flatMap((i) => (i ? [m.ciudades.at(Number(i))] : []))
    .filter((c) => c !== undefined);
}

/** Las ciudades abiertas que niega UNA oración nuestra. Vacío = ninguna. */
function negadaEn(frase: string, { dicho, otroServicio }: Dicho, todas: Mirada): CiudadAbierta[] {
  if (/[?？]\s*$/.test(frase)) return [];
  // Lo que va entre comillas es un texto de la app, no algo que Camila afirme.
  const limpia = frase.replace(citas, ' ');
  const m = sinHomonimas([llano(limpia), llano(dicho)], todas);
  if (!m.ciudades.length) return [];
  const chino = esChino(limpia);
  const t = chino ? marcar(limpia, m).replace(/ /g, '') : marcar(limpia, m);
  if (!/[@~]/.test(t)) return [];
  for (const f of FORMAS) {
    if (f.servicio && otroServicio) continue;
    for (const x of t.matchAll(f.re)) {
      const antes = t.slice(0, x.index).trim();
      const sigue = t.slice(x.index + x[0].length).trim();
      if (NO_AFIRMA.test(`${antes} `) || /[你您]$/.test(antes)) continue;
      if (f.ini && !EMPIEZA.test(antes)) continue;
      if (!TERMINA.test(sigue) && !(f.espera && AVISA.test(sigue))) continue;
      if (f.nombrada && !/[@~]\d/.test(x[0])) continue;
      const ciudades = deLaMarca(x[0], dicho, m);
      if (ciudades.length) return ciudades;
    }
  }
  const fuera = excluidas(t, m);
  const deEl = fuera && sinNombrar('h', dicho, m);
  return deEl && !fuera.includes(deEl.nombre) ? [deEl] : [];
}

/** Los nombres de «solo estamos en X y Z», o null si la oración no dice eso. */
function excluidas(t: string, m: Mirada): string[] | null {
  for (const re of EXCLUYE) {
    const x = re.exec(t);
    if (x && TERMINA.test(t.slice(x.index + x[0].length).trim()) && !NO_AFIRMA.test(`${t} `))
      return (x[1] ?? '').split('_').flatMap((i) => m.ciudades.at(Number(i))?.nombre ?? []);
  }
  return null;
}

/** Las frases de un texto con lo que las separa: [frase, separador, frase, separador…]. */
const enFrases = (texto: string) =>
  texto.split(/((?<=[.!?…;])\s+|(?<=[。！？；\uff01\uff1f])|\n+)/).map((x) => x ?? '');

const conContexto = (dicho: string, antes: string): Dicho => ({
  dicho,
  otroServicio: OTRO_SERVICIO.test(`${llano(dicho)} . ${llano(antes)} `),
});

/** Las ciudades abiertas que niega una respuesta nuestra. Vacío = ninguna. */
export function ciudadesNegadas(texto: string, dicho: string, m: Mirada): CiudadAbierta[] {
  const partes = enFrases(texto);
  const negadas = partes.flatMap((frase, i) =>
    i % 2 ? [] : negadaEn(frase, conContexto(dicho, partes.slice(0, i).join('')), m),
  );
  return [...new Set(negadas)];
}

const SERVICIO_ZH = new Map([
  ['moto', '摩托车'],
  ['carro', '汽车'],
  ['comida', '外卖'],
  ['envios', '快递'],
  ['mercado', '超市'],
  ['farmacia', '药店'],
  ['carga', '货运和搬家'],
]);
export type IdiomaVerdad = 'es' | 'en' | 'zh';

/** La verdad de una ciudad abierta, con lo que la base dice que funciona ahí. Sin prometer viajes. */
export function verdadDeCiudad(ciudad: CiudadAbierta, idioma: IdiomaVerdad): string {
  if (idioma === 'zh')
    return `Divoox 已在 ${ciudad.nombre} 开通\uff1a${ciudad.servicios.map((s) => SERVICIO_ZH.get(s.id) ?? s.en).join('、')}。`;
  const servicios = new Intl.ListFormat(idioma, { type: 'conjunction' }).format(
    ciudad.servicios.map((s) => (idioma === 'en' ? s.en : s.es)),
  );
  return idioma === 'en'
    ? `Divoox is already open in ${ciudad.nombre}: ${servicios}.`
    : `Divoox ya funciona en ${ciudad.nombre}: ${servicios}.`;
}

const EN_INGLES = /\b(is|are|isn t|aren t|not|we|the|when|yet|only|service|soon)\b/;
const idiomaDe = (frase: string): IdiomaVerdad =>
  esChino(frase) ? 'zh' : EN_INGLES.test(llano(frase)) ? 'en' : 'es';

/** «Te avisamos apenas abramos», «toca Avísame cuando llegue»: la espera de la oración que se quitó. */
const ESPERA: readonly RegExp[] = [
  /\b(?:cuando|apenas|en cuanto|una vez que|tan pronto|tan pronto como|hasta que) (?:abramos|lleguemos|arranquemos|este (?:disponible|abiert[ao]|activ[ao])|(?:divoox|el servicio) (?:abra|llegue|arranque))(?=$| (?:,|y|e|te|le|les|~|a [@~]))/,
  /\bavisame cuando llegue(?=$| (?:,|y|e|en|para|~))/,
  /\b(?:when|once|as soon as|until) (?:we|divoox|the service) (?:open|opens|launch|launches|arrive|arrives|get)(?=$| (?:,|and|you|~))/,
  /\bnotify me when it arrives\b/,
  /(?:开放|开通)(?:后|时|之后|的时候)/,
];
/** Si además trae algo de la persona (un número, su cuenta, sus papeles, su dinero), no se quita. */
const IMPORTA =
  /\d|\b(cuenta|registro|cedula|licencia|documentos?|papeles|fotos?|saldo|pagos?|caso|account|documents?|photos?|balance|payments?|case|heridos?|emergencias?|policia|injured|emergency|police)\b|账户|账号|证件|照片|余额|付款/;
/** «…y te avisamos apenas abramos.», al final de una oración que dice otra cosa. */
const COLA =
  /,? y te (?:avis|escrib|notific|mand)\p{L}* (?:apenas|cuando|en cuanto|tan pronto como) (?:abramos|lleguemos|arranquemos)(?: ahí| allá| allí| aquí| en tu ciudad| a tu ciudad| en tu zona| a tu zona)?[.!]*$/iu;

/** Lo que queda de una oración que dependía de la negada: igual, sin la cola, o nada. */
function sinEspera(frase: string, negadas: CiudadAbierta[], m: Mirada): string {
  const cortada = frase.replace(COLA, '.');
  if (cortada !== frase) return cortada;
  const t = marcar(frase, m);
  const zh = t.replace(/ /g, '');
  // Los números de las marcas no son de la persona.
  if (IMPORTA.test(t.replace(/[@~][\d_]+/g, '')) || /\b(?:si|if)\b/.test(t)) return frase;
  if (ESPERA.some((re) => re.test(esChino(frase) ? zh : t))) return '';
  const fuera = excluidas(esChino(frase) ? zh : t, m);
  return fuera && !negadas.some((c) => fuera.includes(c.nombre)) ? '' : frase;
}

/** Un pedazo que no se entiende sin lo que se quitó. */
const CUELGA =
  /^(por|asi|porque|donde|que|segun|con|sin|para|de|del|en|a|al|so|because|where|with|for|in|to)\b/;

const enOracion = (t: string) => {
  const limpia = t.trim();
  const mayuscula = limpia.charAt(0).toUpperCase() + limpia.slice(1);
  return /[.!?…;。！？]$/.test(mayuscula) ? mayuscula : `${mayuscula}.`;
};

/**
 * Una oración que niega, ya con la verdad. De lo que iba en la misma oración se conserva lo que sigue a un
 * «pero» y lo que importa («…y llama al 911», «…y falta la foto de tu cédula»).
 */
function conLaVerdad(frase: string, ctx: Dicho, m: Mirada): string {
  const niega = (t: string) => negadaEn(t, ctx, m);
  const verdades = (cs: CiudadAbierta[]) => cs.map((c) => verdadDeCiudad(c, idiomaDe(frase)));
  const salen: string[] = [];
  const piezas = frase.split(/,?\s+(?:pero|but)\s+/i);
  const sola = piezas.some((p) => niega(p).length);
  for (const pieza of sola ? piezas : [frase]) {
    const cs = niega(pieza);
    if (!cs.length) {
      salen.push(sinEspera(pieza, niega(frase), m));
      continue;
    }
    salen.push(...verdades(cs));
    for (const x of pieza.split(/, | y | and /)) {
      const otra = x.replace(/^(y|and) /, '');
      if (IMPORTA.test(llano(otra)) && !CUELGA.test(llano(otra)) && !niega(otra).length)
        salen.push(sinEspera(otra, cs, m));
    }
  }
  return [...new Set(salen.filter((x) => x.trim()).map(enOracion))].join(' ');
}

/**
 * El texto con cada oración que niega una ciudad abierta cambiada por la verdad, y sin las que solo
 * esperaban esa apertura. Si ninguna la niega, el mismo texto, letra por letra.
 */
export function corregirFrases(texto: string, dicho: string, m: Mirada): string {
  const negadas = ciudadesNegadas(texto, dicho, m);
  if (!negadas.length) return texto;
  const partes = enFrases(texto);
  const dichas = new Set<string>();
  let salida = '';
  for (let i = 0; i < partes.length; i += 2) {
    const frase = partes.at(i) ?? '';
    const separador = partes.at(i + 1) ?? '';
    const ctx = conContexto(dicho, partes.slice(0, i).join(''));
    const cambia = negadaEn(frase, ctx, m).length > 0;
    const guion = /^\s*[-*•]\s+/.exec(frase)?.[0] ?? '';
    let sale = cambia
      ? conLaVerdad(frase.slice(guion.length), ctx, m)
      : sinEspera(frase, negadas, m);
    if (cambia && dichas.has(sale)) sale = '';
    else if (cambia) dichas.add(sale);
    if (sale || !frase) salida += (cambia ? guion : '') + sale + separador;
    else if (separador.includes('\n')) salida = salida.trimEnd() + separador;
  }
  return salida.trim();
}

/** Si un texto no habla de abrir, llegar o dar servicio, no hace falta mirar la base. */
const ABRIR =
  /abiert|\babr|cerrad|activ|disponible|habilitad|operativ|servicio|cobertura|divoox|\bestamos|estemos|\bopera|funcion|trabaj|lleg|arranc|empe[zc]|comen[zc]|inici|lanza|pronto|proxim|despues|parte de|open|closed|available|service|coverage|launch|arriv|soon|\bwe\b|开|服务|运营|上线|覆盖|营业|启动|推出|进入|使用/;
const puedeNegar = (texto: string) => ABRIR.test(llano(texto));

/** Lo que dice la base de las ciudades, con la de la cuenta (`usuarioId`). Null si no se pudo leer. */
export async function mirarCiudades(
  db: D1Database,
  env: Pick<Env, 'SITIO_URL'>,
  usuarioId: string | null,
): Promise<Mirada | null> {
  try {
    // Se carga al usarla: las rutas importan a Camila (igual que en dondeFunciona.ts).
    const { claveCiudadPublica } = await import('../rutas/servicios');
    const [ciudades, { results: zonas }, cuenta] = await Promise.all([
      ciudadesAbiertas(db, env),
      db
        .prepare('SELECT id, nombre, pais FROM zonas')
        .all<{ id: string; nombre: string; pais: string }>(),
      usuarioId
        ? db
            .prepare(
              // La ciudad de VERDAD de la cuenta: la que la tabla pone por defecto no cuenta.
              `SELECT ${ZONA_REAL_SQL} AS zona FROM usuarios u
                 LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
            )
            .bind(usuarioId)
            .first<{ zona: string | null }>()
        : null,
    ]);
    const abierta = (z: { nombre: string; pais: string }) =>
      ciudades.find(
        (c) =>
          c.pais.toUpperCase() === z.pais.toUpperCase() && c.clave === claveCiudadPublica(z.nombre),
      ) ?? null;
    const suZona = zonas.find((z) => z.id === cuenta?.zona);
    const abiertos = new Set(ciudades.flatMap((c) => alias(c.nombre)));
    const cerradas = zonas.filter((z) => !abierta(z)).flatMap((z) => alias(z.nombre));
    return {
      ciudades,
      cerradas: [...new Set(cerradas)].filter((n) => !abiertos.has(n)),
      suya: suZona ? abierta(suZona) : null,
      otraZona: Boolean(cuenta?.zona && !(suZona && abierta(suZona))),
    };
  } catch (e) {
    console.error('camila/ciudadAbierta: no se pudo mirar las ciudades abiertas', e);
    return null;
  }
}

const nombraLugar = (dicho: string, m: Mirada) =>
  nombradas(llano(dicho), m).length > 0 || nombraOtroLugar(dicho, m);

/** Sin ciudad en el mensaje ni en la cuenta («¿y cuándo abren?»), la última que nombró en el hilo. */
async function deQueLugarHabla(
  db: D1Database,
  dicho: string,
  personaId: string | null,
  m: Mirada,
): Promise<string> {
  if (!personaId || m.suya || m.otraZona || nombraLugar(dicho, m)) return dicho;
  const { results } = await db
    .prepare(
      `SELECT texto FROM camila_mensajes WHERE persona_id = ? AND autor = 'persona'
        ORDER BY creado_en DESC, rowid DESC LIMIT 12`,
    )
    .bind(personaId)
    .all<{ texto: string }>();
  return results.find((x) => nombraLugar(x.texto, m))?.texto ?? dicho;
}

/**
 * La respuesta que va a salir, con la verdad en lugar de la oración que niegue una ciudad abierta. `cambio`
 * dice si se cambió algo (la verdad puede nombrar la ciudad de la cuenta). Si algo falla al mirar la base,
 * la respuesta sale como la escribió el modelo y el error queda registrado.
 */
export async function sinNegarCiudades(
  c: Pick<Contexto, 'db' | 'env' | 'persona' | 'sinCuenta' | 'pregunta'>,
  respuesta: string,
): Promise<{ texto: string; cambio: boolean }> {
  const igual = { texto: respuesta, cambio: false };
  if (!puedeNegar(respuesta)) return igual;
  try {
    const m = await mirarCiudades(c.db, c.env, c.persona.usuario_id);
    if (!m) return igual;
    const dicho = await deQueLugarHabla(c.db, c.pregunta, c.sinCuenta ? null : c.persona.id, m);
    const texto = corregirFrases(respuesta, dicho, m);
    if (texto === respuesta) return igual;
    console.warn('camila/ciudadAbierta: una respuesta negaba una ciudad abierta y se corrigió');
    return { texto, cambio: true };
  } catch (e) {
    console.error('camila/ciudadAbierta: no se pudo revisar la respuesta; sale como estaba', e);
    return igual;
  }
}

/** El hilo que se le pasa al modelo, sin ninguna respuesta nuestra que niegue una ciudad abierta. */
export async function corregirHistorial(
  db: D1Database,
  env: Pick<Env, 'SITIO_URL'>,
  hilo: MensajeHilo[],
  usuarioId: string | null,
): Promise<MensajeHilo[]> {
  if (!hilo.some((x) => x.autor !== 'persona' && puedeNegar(x.texto))) return hilo;
  const m = await mirarCiudades(db, env, usuarioId);
  if (!m) return hilo;
  let dicho = '';
  return hilo.map((x) => {
    if (x.autor !== 'persona') return { ...x, texto: corregirFrases(x.texto, dicho, m) };
    if (!dicho || nombraLugar(x.texto, m)) dicho = x.texto;
    return x;
  });
}
