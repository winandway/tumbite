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
/** Una o varias ciudades juntas: «Valencia», «Valencia y Guacara», «la ciudad de Valencia». */
const LS = `(?:la ciudad de )?${L}(?:(?:,| y| e| o| ni| and| or)(?: en| in)? ${L})*`;
const ADV =
  '(?:(?:todavia|aun|por ahora|hoy|ya|ahora|si|tambien|actualmente|de momento|en este momento|por el momento|still|yet|currently|now|already|also|today),? )*';
const AQUI = '(?:tu ciudad|tu zona|esa ciudad|esa zona|la ciudad|your city|that city|the city)';
const DIVOOX =
  '(?:divoox|el servicio|la app|la plataforma|el servicio de divoox|the service|the app)';
/** De quién se habla: la ciudad, Divoox o los dos. Nunca «tu cuenta», «tu documento», «Divoox Plus». */
const SUJ = `(?:(?:en |in )?(?:${LS}|${AQUI}|alla|ahi),? ${ADV}(?:${DIVOOX},? )?|\\b${DIVOOX} (?:(?:en|in) ${LS},? )?)${ADV}`;
const ABIERTA =
  '(?:abiert[oa]s?|operando|operativ[oa]s?|activ[oa]s?|disponibles?|habilitad[oa]s?|lanzad[oa]s?|funcionando|trabajando|en servicio|entre (?:las|ellas)|en la lista)';
/** Después de «abierta» o «servicio» no viene otra cosa («servicio de delivery», «activa tu promoción»). */
const Y_YA =
  '(?! (?:de|del|para) (?!divoox|transporte|viajes|momento)| (?:tu|su|la promo|el cupon)\\b| (?:en|on) (?:el |tu |your )?(?:iphone|ipad|android|telefono|phone))';
const DONDE = `(?:${LS}|alla|aca|ahi|${AQUI})`;
const SERVICIO = '(?:motos?|carros?|comida|envios|carga|motocarga|camiones)';
const CARRERAS = '(?:carreras|viajes|clientes|pedidos|solicitudes)';
const TRABAJAMOS =
  '(?:estamos|trabajamos|operamos|funcionamos|llegamos|prestamos servicio|damos servicio|abrimos|arrancamos)';
const FIN = '(?=\\s*(?:$|[.,;:!?)]))';
const lista = (rs: string[]) => rs.map((r) => new RegExp(r));

/** Niega que ahí funcione. En positivo: solo cuenta lo que habla de la ciudad, de Divoox o de los viajes. */
const NIEGA = lista([
  `\\bno (?:hay|tenemos|tiene|tienen|cuenta con|cuentan con|contamos con|ofrecemos|existe) (?:\\w+ ni )?(?:ningun |nuestro |el |con )?(?:servicios?|cobertura|operacion(?:es)?)\\b${Y_YA}`,
  `${L},? (?:\\w+ ){0,2}?sin (?:servicio\\b${Y_YA}|estar ${ABIERTA})`,
  `${SUJ}no (?:esta|estan|se encuentra|se encuentran) (?:\\w+ )?${ABIERTA}${Y_YA}`,
  `${SUJ}no es una (?:ciudad|zona) (?:con servicio|activa|abierta)`,
  `\\bno estamos (?:${ADV})(?:operando |trabajando |activos |disponibles |abiertos )?(?:en|por) ${DONDE}`,
  `\\bno (?:trabajamos|operamos|funcionamos|llegamos|prestamos servicio|damos servicio|abrimos|arrancamos) ${ADV}(?:en|a|por) ${DONDE}`,
  `\\ben ${LS},? ${ADV}(?:divoox )?${ADV}no ${TRABAJAMOS}(?: todavia| aun)?${FIN}`,
  `\\b${DIVOOX},? ${ADV}no (?:esta|opera|funciona|llega|abre|trabaja) ${ADV}(?:en|a|por) ${DONDE}(?! desde)`,
  `${SUJ}no (?:ha|han) (?:abierto|llegado|arrancado|empezado|iniciado)\\b(?! tu)`,
  `\\bno hemos (?:abierto|llegado|arrancado|empezado) (?:en |a |por )?${DONDE}`,
  `\\b(?:divoox|el servicio) (?:arranca|abre|empieza|llega) (?:en ${L} )?(?:el|para el) (?:\\w+ )?\\d`,
  `\\bestamos (?:por|a punto de) (?:abrir|llegar|arrancar|empezar) (?:en |a )?${DONDE}`,
  `${L}[,:]? (?:muy )?(?:proximamente|pronto)${FIN}|\\b(?:proximamente|muy pronto|pronto)(?: estaremos| llegamos| abrimos)? (?:en|a) ${L}`,
  `\\b(?:no|not have|doesn t have|don t have|does not have|do not have) (?:any )?(?:service|coverage)\\b(?! fee)`,
  `${SUJ}(?:is not|isn t|are not|aren t|has not|hasn t) ${ADV}(?:been )?(?:available|open|opened|operating|active|live|launched|started|arrived)${Y_YA}`,
  `\\bwe (?:are not|aren t|re not|have not|haven t|do not|don t) ${ADV}(?:available |open |opened |operating |operate |work |launched |started |arrived )?(?:in|at) ${DONDE}`,
  `${L} (?:is )?coming soon|\\bcoming soon to ${L}`,
]);

/** Habla de ella como de algo que está por abrir. */
const CUANDO = '\\b(?:cuando|apenas|en cuanto|hasta que|a que|el dia que|es que)';
const POR_ABRIR = lista([
  `${CUANDO} (?:ya )?(?:abramos|lleguemos|arranquemos|empecemos|tengamos servicio|haya servicio)(?: (?:en |a |por )?${DONDE}|${FIN})`,
  `${CUANDO} (?:${DIVOOX}|${LS}) (?:ya )?(?:abra|llegue|arranque|empiece|funcione|opere|tenga servicio|este ${ABIERTA})`,
  `${CUANDO} (?:ya )?(?:abra|llegue|arranque|empiece)(?: divoox| el servicio)?(?: en| a| por)? ${DONDE}`,
  `\\b(?:when|once|as soon as|until) (?:we|divoox|the service|it|${L}) (?:opens?|arrives?|launch(?:es)?|gets? there|reach(?:es)?)\\b`,
]);
const AVISAME = /avisame cuando llegue|notify me when it arrives/;
/** «Todavía no hay carreras en Valencia»; «ahora mismo no hay pedidos cerca» es otra cosa. */
const SIN_CARRERAS = new RegExp(
  `\\b(?:todavia|aun) no (?:hay|tenemos) ${CARRERAS}\\b|\\bno (?:rides|trips) (?:in ${L} )?yet\\b|\\bno (?:rides|trips) in ${L} yet`,
);
const DE_ESTE_RATO = /\b(?:cerca|en este momento|ahora mismo|a esta hora|nearby|right now)\b/;
/** Lo que colgaba de la frase falsa («por eso no te salen carreras», «con ese botón…», «Todavía no, Ana.»). */
const COLGABA = [
  /\b(?:por eso|eso significa)\b.*\bno (?:te|les?) (?:llega|sale|suena|cae|aparece|va a (?:sonar|llegar|salir|mandar|mostrar))/,
  /\b(?:ese|el) (?:aviso|boton)\b|\bactivarl[oa]\b/,
  /\b(?:nuevas ciudades|ciudad nueva|una ciudad arranca|apertura de ciudades)\b/,
  /^\W*(?:todavia|aun) no\b.{0,25}$/,
];
const CONDICION = /(?:^|[\s,;:(¿])(?:si|aunque|if|even if|although) /;

/** Lo que es de la persona, o de otra cosa: no habla de si la ciudad funciona. */
const DE_OTRA_COSA =
  /\b(?:cuentas?(?! con\b)|documentos?|papeles|licencia|rcv|poliza|seguro|solicitud|registro|perfil|vehiculos?|placa|fotos?|saldo|recargas?|pagos?|retiros?|promocion(?:es)?|cupon(?:es)?|regalos?|bonos?|plus|flex|delivery|restaurantes?|tiendas?|farmacias?|oficina|gerente|taxi|account|documents?|license|insurance|application|vehicle|balance|payments?|promotions?|coupons?)\b/;
const DE_OTRA_COSA_ZH =
  /账户|帐户|賬戶|文件|证件|保险|保險|申请|申請|外卖|外賣|促销|优惠|车辆|余额/;

/** «Divoox está arrancando en El Vigía y Tucaní»: la lista vieja, como si no hubiera más. */
const LISTA_CORTA = new RegExp(
  `(?:^|\\b(?:divoox|servicio|app|plataforma|estamos|que|hoy|por ahora|actualmente|we|it) )(?:\\w+ ){0,3}?(?:arranc\\w+|operando|solo|unicamente|por ahora es|divoox esta|starting|operating|only)(?: \\w+){0,2}? (?:en |in )?(${L}(?:(?:,| y| e| and| en| in|\\(|\\)|\\s)+${L})*)`,
);
const NO_ES_TODO = /\b(?:entre otras|por ejemplo|tambien|y mas|among others|for example|also)\b/;

/** Dice que ahí ya funciona. */
const AFIRMA = lista([
  `\\b(?:hay|tenemos|tiene|tienen|cuenta con) (?:servicios?\\b${Y_YA}|${CARRERAS}\\b|(?:el )?servicio de ${SERVICIO}|${SERVICIO}\\b)`,
  `${SUJ}(?:esta|estan|estamos) (?:\\w+ )?${ABIERTA}${Y_YA}`,
  `\\b(?:ya |hoy |tambien )?estamos (?:operando |trabajando |funcionando )?en ${L}`,
  `\\bya (?:llegamos|abrimos|arrancamos|operamos|trabajamos) (?:en|a) ${L}`,
  `${SUJ}(?:funciona|funcionan|opera|operan|operamos|trabajamos)(?: (?:divoox|el servicio|${SERVICIO})|${FIN})`,
  `\\b(?:${SERVICIO}|divoox|el servicio) ${ADV}(?:funciona|funcionan|opera|operan) ${ADV}en ${L}`,
  `\\bpuedes (?:\\w+ )?(?:pedir|recibir|tomar|hacer|usar|mandar|enviar) (?:un |una |tus? )?(?:${CARRERAS}|viaje|carrera|${SERVICIO})\\b`,
  `\\bpuedes (?:\\w+ )?(?:trabajar|conectarte y (?:trabajar|recibir))\\b`,
  `\\bte (?:pueden |van a |ya )?(?:salen|llegan|salir|llegar) ${CARRERAS}\\b`,
  `${L} is ${ADV}(?:available|open|operating|active|live)\\b|\\bwe are ${ADV}in ${L}`,
]);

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

const TODAVIA_NO_ZH = '(?:还没有?|還沒有?|尚未|没有|沒有|暂未|暫未|未)';
const DA_SERVICIO_ZH = '(?:开通|開通|服务|服務|运营|營運|开放|開放|上线|上線)';
const NIEGA_ZH = new RegExp(
  `${L}[^，。]{0,8}${TODAVIA_NO_ZH}[^，。]{0,4}${DA_SERVICIO_ZH}|${TODAVIA_NO_ZH}\\s*在\\s*${L}\\s*[^，。]{0,4}${DA_SERVICIO_ZH}`,
);

/** Solo lo que puede hablar de dónde funciona se mira (lo demás no lee ni la memoria). */
const PUEDE_SER =
  /servicio|cobertura|abr|abiert|arranc|oper|funcion|trabaj|lleg|disponib|habilit|lanzad|activ|estamos|puedes|tenemos|pronto|proximamente|carreras|\bsin\b|\bhay\b|servic|open|available|launch|coverage|soon|rides|\bwe\b|[没沒未]/;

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

/** Las partes de una frase: «tu cuenta está lista, pero en Valencia no hay servicio» son dos. */
const PARTES =
  /\s*[;:]\s+|,\s+(?!(?:muy )?(?:pr[oó]ximamente|pronto)\b)|\s+(?=(?:pero|porque|mientras|así que|asi que|but|because|so)\s)/;

type Negacion = 'ciudad' | 'viajes' | 'por_abrir' | 'un_servicio';

/** Qué niega esta parte de la frase. Lo de su cuenta, sus papeles u otra cosa no niega la ciudad. */
function queNiega(parte: string): Negacion | null {
  const antes = (r: RegExp) => {
    const m = r.exec(parte);
    // El patrón puede empezar en la ciudad: se mira hasta donde termina lo negado.
    return m && !DE_OTRA_COSA.test(parte.slice(0, m.index + m[0].length)) ? m : null;
  };
  const niega = NIEGA.some((r) => antes(r));
  // «Cuando abramos en Valencia» da la ciudad por cerrada, se hable de lo que se hable antes.
  const porAbrir = POR_ABRIR.some((r) => r.test(parte));
  const carreras = !DE_ESTE_RATO.test(parte) && Boolean(antes(SIN_CARRERAS));
  if ((niega || porAbrir || carreras || /\bno\b/.test(parte)) && UN_SERVICIO.test(parte))
    return 'un_servicio';
  return niega ? 'ciudad' : carreras ? 'viajes' : porAbrir ? 'por_abrir' : null;
}

function marcar(frase: string, ix: Indice): string {
  let t = sinAcentos(frase);
  if (ix.busca)
    t = t.replace(ix.busca, (f) => {
      const i = ix.porForma.get(f);
      return i === undefined ? f : `@${i}@`;
    });
  // «Valencia, Carabobo» y «Valencia (Carabobo)» son un solo lugar: el primero.
  const estado = (i: string) => Boolean(ix.lugares[Number(i)]?.ciudades);
  return t.replace(/@(\d+)@(?:, | \(|, estado |, en )@(\d+)@\)?/g, (todo, a: string, b: string) =>
    !estado(a) && estado(b) ? `@${a}@` : todo,
  );
}

function mirar(frase: string, ix: Indice, suya: Lugar | null, previo: Lugar | null): Mirada {
  let t = marcar(frase, ix);
  const lugaresDe = (x: string) =>
    [...new Set([...x.matchAll(/@(\d+)@/g)].map((m) => Number(m[1])))].map((i) => ix.lugares[i]!);

  if (/[\u4e00-\u9fff]/.test(t)) {
    if (DE_OTRA_COSA_ZH.test(t) || !NIEGA_ZH.test(t)) return BIEN;
    const l = lugaresDe(t).find((x) => x.servicios.length);
    return l ? { que: 'falsa', lugar: l } : BIEN;
  }

  // 1. La lista vieja, dicha como si no hubiera más ciudades.
  const corta = LISTA_CORTA.exec(t);
  let listaVieja = false;
  if (
    corta &&
    !NO_ES_TODO.test(t) &&
    !DE_OTRA_COSA.test(corta[0]!) &&
    !DE_OTRA_COSA.test(t.slice(0, corta.index)) &&
    !serviciosNombrados(corta[0]!, '').length
  ) {
    const dichas = lugaresDe(corta[1]!).filter((l) => !l.ciudades);
    const abiertas = ix.lugares.filter((l) => !l.ciudades && conViajes(l)).length;
    const sola = /\b(?:solo|unicamente|por ahora|only)\b/.test(corta[0]!);
    if ((dichas.length > 1 || (sola && dichas.length)) && abiertas > dichas.length) {
      listaVieja = true;
      t = t.replace(corta[0]!, ' ');
    }
  }
  const lugares = lugaresDe(t);
  const condicion = CONDICION.test(` ${t}`);

  // 2. Niega una ciudad, parte por parte: la que nombra esa parte o, si no nombra, la de antes.
  let deAntes: Lugar[] = [];
  let suelta = false;
  for (const parte of t.split(PARTES)) {
    const aqui = lugaresDe(parte);
    if (aqui.length) deAntes = aqui;
    const niega = queNiega(parte);
    if (!niega) continue;
    const de = aqui.length ? aqui : deAntes.length ? deAntes : lugares.length === 1 ? lugares : [];
    if (niega === 'un_servicio') {
      const ids = serviciosNombrados(parte, parte);
      const falsa = de.find((l) => ids.some((id) => l.servicios.some((s) => s.id === id)));
      if (falsa) return { que: 'falsa', lugar: falsa };
      continue;
    }
    // Donde solo hay Camiones, negar «el servicio» se precisa; «cuando abramos» sigue siendo verdad.
    const abierta = (l: Lugar) => (niega === 'ciudad' ? l.servicios.length > 0 : conViajes(l));
    if (de.length) {
      const falsa = de.find(abierta);
      if (falsa) return { que: 'falsa', lugar: falsa };
      continue;
    }
    // «Tu ciudad» es la de su cuenta; «allá», la que se venía nombrando. Una condición no afirma nada.
    const l = /\b(?:tu|esa) (?:ciudad|zona)\b|\byour city\b/.test(parte)
      ? suya
      : /\b(?:alla|ahi)\b/.test(parte)
        ? (previo ?? suya)
        : null;
    if (l && conViajes(l) && !condicion && niega !== 'viajes') return { que: 'falsa', lugar: l };
    suelta = true;
  }
  if (AVISAME.test(t)) {
    if (lugares.length === 1 && conViajes(lugares[0]!)) return { que: 'falsa', lugar: lugares[0]! };
    suelta ||= !lugares.length;
  }
  if (listaVieja) return { que: 'falsa', lugar: lugares.find(conViajes) ?? lugares[0] ?? suya };
  if (suelta || COLGABA.some((r) => r.test(t.trim()))) return { que: 'arrastre' };

  // 3. Afirma algo que la base no tiene en NINGUNO de los lugares que nombra.
  if (condicion || /[?¿]/.test(t)) return BIEN;
  for (const tramo of t.split(/;\s+|\s+(?=pero\s)/)) {
    if (/\b(?:no|sin|tampoco|cuando(?! quieras)|not|when(?!ever))\b/.test(tramo)) continue;
    if (!AFIRMA.some((r) => r.test(tramo))) continue;
    const aqui = lugaresDe(tramo);
    const de = aqui.length ? aqui : /\btu (?:ciudad|zona)\b/.test(tramo) && suya ? [suya] : [];
    if (!de.length) continue;
    const ids = serviciosNombrados(tramo, frase);
    const mal = ids.length
      ? ids.some((id) => !de.some((l) => l.servicios.some((s) => s.id === id)))
      : !de.some(conViajes);
    if (mal) return { que: 'falsa', lugar: de[0]! };
  }
  return BIEN;
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/**
 * Lo de su cuenta que venía en la misma frase se queda: «Tu cuenta está lista, pero en Valencia no hay
 * servicio» sale «Tu cuenta está lista. En Valencia ya funcionan…».
 */
function loSuyo(frase: string, ix: Indice): { antes: string; despues: string } {
  const partes = frase.trim().split(PARTES);
  const marcadas = partes.map((p) => marcar(p, ix));
  const falsa = (t: string) =>
    Boolean(queNiega(t)) || AVISAME.test(t) || LISTA_CORTA.test(t) || NIEGA_ZH.test(t);
  // Si lo falso era una afirmación, la frase entera es lo que se cambia.
  if (!marcadas.some(falsa)) return { antes: '', despues: '' };
  const suyas = marcadas.map((t) => {
    return DE_OTRA_COSA.test(t) && !falsa(t);
  });
  const limpiar = (xs: string[]) =>
    mayuscula(
      xs
        .join(', ')
        .replace(/^(?:pero|y|porque|así que|además|but|and|so|because)\s+/i, '')
        .replace(/\s+(?:y|e|pero|and|but)$/i, '')
        .replace(/[.!…]+$/, '')
        .trim(),
    );
  const corte = suyas.indexOf(false);
  if (corte < 0) return { antes: '', despues: '' };
  const fin = suyas.lastIndexOf(false);
  const antes = limpiar(partes.slice(0, corte));
  const despues = limpiar(partes.slice(fin + 1));
  return { antes: antes && `${antes}. `, despues: despues && ` ${despues}.` };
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
    const { antes, despues } = zh ? { antes: '', despues: '' } : loSuyo(p, ix);
    const nueva = dichas.has(dice) ? '' : dice;
    if (!`${antes}${nueva}${despues}`.replace(/ {2,}/g, ' ').trim()) return quitar(i);
    dichas.add(dice);
    sale += `${VINETA.exec(p)?.[0] ?? ''}${`${antes}${nueva}${despues}`.replace(/ {2,}/g, ' ').trim()}${/\s*$/.exec(p)?.[0] ?? ''}`;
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
        marcada
          .split(PARTES)
          .some((x) => /@0@|tu ciudad|your city/.test(x) && Boolean(queNiega(x)));
      if (!falsa) return p;
      cambio = true;
      if (dicha) return '';
      dicha = true;
      return `${LA_APP_TE_DICE[idioma]}${/\s*$/.exec(p)?.[0] ?? ''}`;
    })
    .join('');
  return cambio ? sale.trim() : texto;
}
