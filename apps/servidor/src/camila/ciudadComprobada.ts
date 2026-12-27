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
/** Después de «abierta» o «servicio» no viene otra cosa («servicio de delivery», «disponible el botón»). */
const Y_YA =
  '(?! (?:de|del|para) (?!divoox|transporte|viajes|momento)| (?:tu|su|un|una|el|la|los|las) (?!servicio|app|plataforma|ciudad|zona)| (?:en|on) (?:el |tu |your )?(?:iphone|ipad|android|telefono|phone))';
/** Lo negado es para ALGUIEN o para algunos («carreras para ti», «a motos sin placa»), no de la ciudad. */
const PARA_ALGUIEN =
  /\b(?:para (?:ti|usted)\b|para (?:tu|su) (?!ciudad|zona)|a tu nombre|mientras (?:debas|tengas|no)|(?:para|a) (?:los |las )?(?:motos?|carros?|vehiculos?|conductores|personas) (?:sin|con|de|que|mas|menores|viej\w+)\b|(?:para|a) menores|for you\b|for your (?!city|area))/;
const DONDE = `(?:${LS}|alla|aca|ahi|${AQUI})`;
const SERVICIO = '(?:motos?|carros?|comida|envios|carga|motocarga|camiones|ambulancias?)';
const CARRERAS = '(?:carreras|viajes|clientes|pedidos|solicitudes)';
const TRABAJAMOS =
  '(?:estamos|trabajamos|operamos|funcionamos|llegamos|prestamos servicio|damos servicio|abrimos|arrancamos)';
const FIN = '(?=\\s*(?:$|[.,;:!?)]))';
const lista = (rs: string[]) => rs.map((r) => new RegExp(r));

/** Niega que ahí funcione. En positivo: solo cuenta lo que habla de la ciudad, de Divoox o de los viajes. */
const NIEGA = lista([
  `\\bno (?:hay|tenemos|tiene|tienen|cuenta con|cuentan con|contamos con|ofrecemos|existe) (?:\\w+ ni )?(?:ningun |nuestro |el |con )?(?:servicios?|cobertura|operacion(?:es)?)\\b${Y_YA}`,
  `${L},? (?:\\w+ ){0,2}?sin (?:servicio\\b${Y_YA}|estar ${ABIERTA})`,
  `${SUJ}no (?:esta|estan|estamos|se encuentra|se encuentran) (?:\\w+ )?${ABIERTA}${Y_YA}`,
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
  `(?:${LS}|${AQUI}) ${ADV}no aparece (?:\\w+ ){0,2}?(?:con|como|entre) `,
  `\\bno hay divoox\\b(?! (?:plus|flex|business|driver))`,
  `\\b(?:divoox|the service|the app) (?:is not|isn t) ${ADV}(?:available |open |operating |live )?(?:in|at) ${DONDE}`,
  `\\b(?:rides|trips) (?:are not|aren t) ${ADV}(?:available|open|operating|active|live)(?: yet)?(?: (?:in|at) ${DONDE}|${FIN})`,
  `\\bno se han? abierto (?:las |los |el )?(?:${CARRERAS}|servicio)`,
  `${L} (?:is )?coming soon|\\bcoming soon to ${L}`,
]);

/** Habla de ella como de algo que está por abrir. */
const CUANDO = '\\b(?:cuando|apenas|en cuanto|hasta que|a que|el dia que|es que|falta que)';
const POR_ABRIR = lista([
  `${CUANDO} (?:ya )?(?:abramos|lleguemos|arranquemos|empecemos|tengamos servicio|haya servicio)(?: (?:en |a |por )?${DONDE}|${FIN})`,
  `${CUANDO} (?:${DIVOOX}|${LS}) (?:ya )?(?:abra|llegue|arranque|empiece|funcione|opere|tenga servicio|este ${ABIERTA})`,
  `${CUANDO} (?:ya )?(?:abra|llegue|arranque|empiece)(?: divoox| el servicio)?(?: en| a| por)? ${DONDE}`,
  `\\b(?:when|once|as soon as|until) (?:we|divoox|the service|it|${L}) (?:opens?|arrives?|launch(?:es)?|gets? there|reach(?:es)?)\\b`,
]);
const AVISAME = /avisame cuando llegue|notify me when it arrives/;
/** «Todavía no hay carreras en Valencia»; «ahora mismo no hay pedidos cerca» es otra cosa. */
const SIN_CARRERAS = new RegExp(
  `\\b(?:todavia|aun) no (?:hay|tenemos) ${CARRERAS}\\b|\\bno (?:hay|tenemos) ${CARRERAS}(?: en ${L})? (?:todavia|aun)\\b|\\bno (?:rides|trips) (?:in ${L} )?yet\\b|\\bno (?:rides|trips) in ${L} yet`,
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
/**
 * El motivo real por el que alguien no trabaja nunca se quita. Cuenta un PROBLEMA (vencida, te falta, debes,
 * sube tu…), no nombrar un papel: «aunque tu cédula esté aprobada» no es un motivo.
 */
const PAPEL =
  '(?:cedula|certificado|antecedentes|identidad|licencia|rcv|poliza|seguro|documentos?|papeles|foto|placa)';
const PROBLEMA = new RegExp(
  `\\b(?:vencid[oa]s?|vencio|rechazad[oa]s?|bloquead[oa]|suspendid[oa]|expired|rejected|blocked|suspended|missing|you owe|te faltan?(?! (?:que|la ciudad))|faltan? (?:tu|la|el|los|las|tus) ${PAPEL}|(?<!no )debes (?!esperar)|tienes (?:una )?deuda|sin ${PAPEL}|(?:sube|subir|manda|mandar|envia|enviar|renueva|renovar|actualiza|actualizar) (?:tu |la |el |los |las |tus |una? )?${PAPEL}|upload your|${PAPEL} (?:\\w+ )?no (?:esta|fue))\\b`,
);
const CONCEDE = /\b(?:aunque|even if|even though|although)\b[^,.;]*/g;
const tieneMotivo = (m: string) => PROBLEMA.test(m.replace(CONCEDE, ' '));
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
  ['ambulancia', /\bambulancias?\b|\bambulances?\b/],
];
const serviciosNombrados = (frase: string, original: string) => [
  ...PALABRAS.filter(([, r]) => r.test(frase)).map(([id]) => id),
  // «Carga» es el servicio; «te carga el saldo», no.
  ...(/\bCarga\b/.test(original) ? ['carga'] : []),
];
/** La frase niega UN servicio («todavía no hay Envíos en Valencia»), no la ciudad. */
const UN_SERVICIO = new RegExp(
  `servicio (?:de|para) ${SERVICIO}|(?<!\\b(?:tu|su|la|una|esa|mi) )\\b${SERVICIO}(?: y ${SERVICIO})?,? ${ADV}no (?:esta|estan|hay|funciona|funcionan|opera|operan|llega|se puede)\\b|\\bno (?:hay|tenemos|tiene|funciona|funcionan) (?:el |la |los )?${SERVICIO}\\b`,
);

const TODAVIA_NO_ZH = '(?:还没有?|還沒有?|尚未|没有|沒有|暂未|暫未|未)';
const DA_SERVICIO_ZH = '(?:开通|開通|服务|服務|运营|營運|开放|開放|上线|上線)';
const NIEGA_ZH = new RegExp(
  `${L}[^，。]{0,8}${TODAVIA_NO_ZH}[^，。]{0,4}${DA_SERVICIO_ZH}|${TODAVIA_NO_ZH}\\s*在\\s*${L}\\s*[^，。]{0,4}${DA_SERVICIO_ZH}`,
);

/** Solo lo que puede hablar de dónde funciona se mira (lo demás no lee ni la memoria). */
const PUEDE_SER =
  /\bdivoox\b|servicio|cobertura|abr|abiert|arranc|oper|funcion|trabaj|lleg|disponib|habilit|lanzad|activ|estamos|puedes|tenemos|pronto|proximamente|carreras|\bsin\b|\bhay\b|servic|open|available|launch|coverage|soon|rides|\bwe\b|[没沒未]/;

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
  /** Falsa: esas partes se cambian por lo que dice la base de ese lugar (sin lugar, la frase general). */
  | { que: 'falsa'; lugar: Lugar | null; malas: Set<number> }
  /** No nombra lugar: cae solo si otra frase del mensaje era falsa. */
  | { que: 'arrastre' };

const BIEN: Mirada = { que: 'bien' };

type Parte = { texto: string; /** Lo que la separa de la anterior. */ sep: string; m: string };

const OTRO_DE_LA_LISTA = `(?:y )?(?:${SERVICIO}|food|cars?|trucks|deliveries)\\b`;
/**
 * Dónde se parte una frase: «tu cuenta está lista, pero en Valencia no hay servicio» son dos partes. Los
 * lugares van tapados con «@»: una lista de ciudades o de servicios no se parte, ni «En Valencia, todavía…».
 */
const PARTES = new RegExp(
  [
    '\\s*[;:]\\s+',
    `(?<!(?:^|[,;:] )\\s*(?:y )?(?:en |in )?@+),\\s+(?!${OTRO_DE_LA_LISTA}|(?:muy )?(?:proximamente|pronto)\\b|(?<=@,\\s+)(?:(?:y|e|o|ni|and|or) )?(?:en |in )?@)`,
    '\\s+(?=(?:pero|porque|mientras|asi que|para cuando|but|because|so)\\s)',
    '(?<!@)\\s+(?=(?:y|and)\\s(?:en|in|cuando|divoox|todavia|aun|no|por eso|la ciudad)\\s)',
  ].join('|'),
  'g',
);

function partir(frase: string, ix: Indice): Parte[] {
  let plana = sinAcentos(frase);
  // Cada letra en su sitio; si algún signo raro cambia el largo, la frase va entera.
  if (plana.length !== frase.length) return [{ texto: frase, sep: '', m: marcar(frase, ix) }];
  if (ix.busca) {
    const tapar = (a: number, b: number) => {
      plana = plana.slice(0, a) + '@'.repeat(b - a) + plana.slice(b);
    };
    let antes: { fin: number; estado: boolean } | null = null;
    for (const h of [...plana.matchAll(ix.busca)]) {
      const estado = Boolean(ix.lugares[ix.porForma.get(h[0])!]?.ciudades);
      const fin = h.index + h[0].length;
      const entre = antes && plana.slice(antes.fin, h.index);
      // «Valencia, Carabobo» es un solo lugar.
      if (antes && !antes.estado && estado && /^(?:, | \(|, estado |, en )$/.test(entre!))
        tapar(antes.fin, entre === ' (' && plana[fin] === ')' ? fin + 1 : fin);
      tapar(h.index, fin);
      antes = { fin, estado };
    }
  }
  const salen: Parte[] = [];
  let desde = 0;
  let sep = '';
  const poner = (hasta: number) => {
    const texto = frase.slice(desde, hasta);
    salen.push({ texto, sep, m: marcar(texto, ix) });
  };
  for (const h of plana.matchAll(PARTES)) {
    if (!h.index) continue;
    poner(h.index);
    sep = frase.slice(h.index, h.index + h[0].length);
    desde = h.index + h[0].length;
  }
  poner(frase.length);
  return salen;
}

type Negacion = 'ciudad' | 'viajes' | 'por_abrir' | 'un_servicio';

/** Qué niega esta parte de la frase. Lo de su cuenta, sus papeles u otra cosa no niega la ciudad. */
function queNiega(parte: string): Negacion | null {
  const antes = (r: RegExp) => {
    const m = r.exec(parte);
    // El patrón puede empezar en la ciudad: se mira hasta donde termina lo negado.
    return m && !DE_OTRA_COSA.test(parte.slice(0, m.index + m[0].length)) ? m : null;
  };
  // «Cuando abramos en Valencia» da la ciudad por cerrada, se hable de lo que se hable antes.
  const porAbrir = POR_ABRIR.some((r) => r.test(parte));
  if (!porAbrir && PARA_ALGUIEN.test(parte)) return null;
  const niega = NIEGA.some((r) => antes(r));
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
  const t = marcar(frase, ix);
  const lugaresDe = (x: string) =>
    [...new Set([...x.matchAll(/@(\d+)@/g)].map((m) => Number(m[1])))].map((i) => ix.lugares[i]!);

  if (/[\u4e00-\u9fff]/.test(t)) {
    const malas = new Set<number>();
    let lugar: Lugar | null = null;
    frase.split(COMA_ZH).forEach((x, i) => {
      const m = marcar(x, ix);
      const l = lugaresDe(m).find((y) => y.servicios.length);
      if (!l || DE_OTRA_COSA_ZH.test(m) || !NIEGA_ZH.test(m)) return;
      malas.add(i);
      lugar ??= l;
    });
    return malas.size ? { que: 'falsa', lugar, malas } : BIEN;
  }

  const partes = partir(frase, ix);
  const malas = new Set<number>();
  let falsa: Lugar | null = null;
  const mala = (i: number, l: Lugar | null) => {
    malas.add(i);
    falsa ??= l;
  };
  const condicion = CONDICION.test(` ${t}`);

  // 1. La lista vieja, dicha como si no hubiera más ciudades.
  let listaVieja = false;
  const abiertas = ix.lugares.filter((l) => !l.ciudades && conViajes(l)).length;
  const ms = partes.map(({ m }, i) => {
    const corta = LISTA_CORTA.exec(m);
    if (
      !corta ||
      NO_ES_TODO.test(t) ||
      DE_OTRA_COSA.test(m.slice(0, corta.index + corta[0].length)) ||
      serviciosNombrados(corta[0], '').length
    )
      return m;
    const dichas = lugaresDe(corta[1]!).filter((l) => !l.ciudades);
    const sola = /\b(?:solo|unicamente|por ahora|only)\b/.test(corta[0]);
    if (!(dichas.length > 1 || (sola && dichas.length)) || abiertas <= dichas.length) return m;
    listaVieja = true;
    malas.add(i);
    return m.replace(corta[0], ' ');
  });
  const lugares = [...new Set(ms.flatMap(lugaresDe))];

  // 2. Niega una ciudad, parte por parte: la que nombra esa parte o, si no nombra, la de antes.
  let deAntes: Lugar[] = [];
  let suelta = false;
  ms.forEach((parte, i) => {
    const aqui = lugaresDe(parte);
    if (aqui.length) deAntes = aqui;
    const niega = queNiega(parte);
    if (!niega) return;
    const de = aqui.length ? aqui : deAntes.length ? deAntes : lugares.length === 1 ? lugares : [];
    if (niega === 'un_servicio') {
      const ids = serviciosNombrados(parte, parte);
      const l = de.find((x) => ids.some((id) => x.servicios.some((s) => s.id === id)));
      if (l) mala(i, l);
      return;
    }
    // Donde solo hay Camiones, negar «el servicio» se precisa; «cuando abramos» sigue siendo verdad.
    const abierta = (l: Lugar) => (niega === 'ciudad' ? l.servicios.length > 0 : conViajes(l));
    if (de.length) {
      const l = de.find(abierta);
      if (l) mala(i, l);
      return;
    }
    // «Tu ciudad» es la de su cuenta; «allá», la que se venía nombrando. Una condición no afirma nada.
    const l = /\b(?:tu|esa) (?:ciudad|zona)\b|\byour city\b/.test(parte)
      ? suya
      : /\b(?:alla|ahi)\b/.test(parte)
        ? (previo ?? suya)
        : null;
    if (l && conViajes(l) && !condicion && niega !== 'viajes') mala(i, l);
    else suelta = true;
  });
  if (AVISAME.test(t)) {
    // El botón de avisar y los pasos para llegar a él.
    if (lugares.length === 1 && conViajes(lugares[0]!))
      ms.forEach((m, i) => {
        if (AVISAME.test(m) || PASO.test(m)) mala(i, lugares[0]!);
      });
    else suelta ||= !lugares.length;
  }
  if (falsa || listaVieja)
    return {
      que: 'falsa',
      lugar: falsa ?? lugares.find(conViajes) ?? lugares[0] ?? suya,
      malas,
    };
  if (suelta || (!tieneMotivo(t) && COLGABA.some((r) => r.test(t.trim()))))
    return { que: 'arrastre' };

  // 3. Afirma algo que la base no tiene en NINGUNO de los lugares que nombra.
  if (condicion || /[?¿]/.test(t)) return BIEN;
  let tramo: number[] = [];
  const mirarTramo = () => {
    const junto = tramo.map((i) => ms[i]!).join(', ');
    if (!/\b(?:no|sin|tampoco|cuando(?! quieras)|not|when(?!ever))\b/.test(junto)) {
      let de: Lugar[] = /\btu (?:ciudad|zona)\b/.test(junto) && suya ? [suya] : [];
      for (const i of tramo) {
        const m = ms[i]!;
        if (lugaresDe(m).length) de = lugaresDe(m);
        if (!de.length || /\botras? ciudad/.test(m) || !AFIRMA.some((r) => r.test(m))) continue;
        const ids = serviciosNombrados(m, partes[i]!.texto);
        const mal = ids.length
          ? ids.some((id) => !de.some((l) => l.servicios.some((s) => s.id === id)))
          : !de.some(conViajes);
        if (mal) mala(i, de[0]!);
      }
    }
    tramo = [];
  };
  partes.forEach(({ sep, m }, i) => {
    if (/;/.test(sep) || /^pero\b/.test(m)) mirarTramo();
    tramo.push(i);
  });
  mirarTramo();
  return malas.size ? { que: 'falsa', lugar: falsa, malas } : BIEN;
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const PASO = /^\W*(?:entra|abre|elige|ve|toca|activa|open|go|tap|choose)\b/;
/** Lo que solo tenía sentido si la ciudad estaba cerrada, y las muletillas que se quedarían solas. */
const CONSECUENCIA = [
  ...COLGABA,
  /\b(?:asi que|por eso|por lo que|entonces|so|that s why)\b.*\b(?:no|not|won t)\b.*\b(?:carreras|viajes|solicitudes|sonar|llegar|salir|conectar\w*|rides|trips)\b/,
  /\bno (?:te|les?) (?:llegan?|salen?|suenan?|caen?|aparecen?|manda) ?(?:nada|ninguna?)? ?(?:carreras?|viajes?|solicitud(?:es)?)?\W*$/,
  /^\W*(?:y )?por eso\b.*\b(?:conect\w+|suene)\b/,
  /\b(?:ciudad por ciudad|city by city|poco a poco|lanzamiento)\b/,
  /\b(?:divoox|app|servicio|estamos)\b.*\barrancando (?:solo )?en\b/,
  /\bte (?:avis\w+|vamos a avisar|lo avisa)|\b(?:let you know|notify you)\b/,
  /\b(?:vas a poder|podras|vas a recibir|te van a llegar|te llegaran|you ll be able|you will be able)\b/,
  /\bpuedes (?:\w+ )?(?:pedir|conectarte|trabajar|recibir)\b/,
  /^\W*lo (?:unico )?que (?:falta|pasa|sucede|ocurre) es(?: la ciudad| que| esto)?\W*$/,
  /^\W*(?:(?:todavia|aun) no|no|asi es|correcto|exacto|cierto|por ahora|hoy|de momento|por el momento|not yet|that s right|for now|today)\W*$/,
];
const ABRE_Y_NO_CIERRA = /^\W*(?:y |e |o |and )?(?:si|cuando|apenas|con|if|when)\s/;
/** «No te van a llegar carreras»: con la ciudad abierta es falso, se hable de lo que se hable. */
const SIN_CARRERAS_PARA_TI =
  /\bno (?:te|les?) (?:llegan?|salen?|suenan?|caen?|aparecen?|van? a (?:sonar|llegar|salir|caer|mostrar))\b/;
/** «Aunque tu cédula esté aprobada» se queda sin lo que seguía. */
const AUNQUE_SUELTO =
  /^\W*(?:y |pero )?aunque\b.*\b(?:este|esten|sea|sean|tengas|subas|debas|hayas?|quedes?)\b/;
const sobra = (m: string) =>
  !tieneMotivo(m) &&
  (SIN_CARRERAS_PARA_TI.test(m) ||
    AUNQUE_SUELTO.test(m) ||
    (!DE_OTRA_COSA.test(m) && CONSECUENCIA.some((r) => r.test(m))));

/**
 * Quita SOLO las partes falsas (y lo que colgaba de ellas), pone ahí lo que dice la base y deja todo lo
 * demás con sus palabras: «Tu cuenta está lista, pero en Valencia no hay servicio, llama al 0412» sale
 * «Tu cuenta está lista. En Valencia ya funcionan Moto y Carro. Llama al 0412».
 */
function rearmar(partes: Parte[], malas: Set<number>, dice: string): string {
  const cierre = /[.!?…]+["»”)]*\s*$/.exec(partes.at(-1)!.texto)?.[0].trim() ?? '.';
  const fuera = partes.map((x, i) => malas.has(i) || sobra(x.m));
  const oraciones: string[] = [];
  let puesta = false;
  let i = 0;
  while (i < partes.length) {
    if (fuera[i]) {
      if (malas.has(i) && !puesta) {
        puesta = true;
        if (dice) oraciones.push(dice);
      }
      i += 1;
      continue;
    }
    let j = i;
    while (j < partes.length && !fuera[j]) j += 1;
    const alFinal = j === partes.length;
    let hasta = j;
    // «…, si Valencia aún no aparece» o «cuando abras la app» se quedaron sin lo que seguía: no dicen nada.
    const suelta = (x: Parte) =>
      ABRE_Y_NO_CIERRA.test(x.m) &&
      !tieneMotivo(x.m) &&
      (/@|\bciudad\b/.test(x.m) || !DE_OTRA_COSA.test(x.m));
    while (!alFinal && hasta > i + 1 && suelta(partes[hasta - 1]!)) hasta -= 1;
    const sola = hasta === i + 1 ? partes[i]! : null;
    let queda = partes
      .slice(i, hasta)
      .map((x, k) => (k ? x.sep : '') + x.texto)
      .join('');
    i = j;
    if (sola && suelta(sola) && (puesta || !dice || /@|\bciudad\b/.test(sola.m))) continue;
    queda = queda
      .trim()
      .replace(/^(?:pero|y|e|porque|así que|but|and|so|because)\s+/i, '')
      .replace(/[\s.,;:!…]+$/, '')
      .replace(/,?\s+(?:y|e|pero|and|but)$/i, '');
    if (!/[\p{L}\d]/u.test(queda)) continue;
    // «Hola, Ana» o «Si quieres trabajar» van pegados a lo que sigue.
    const pegada =
      !puesta &&
      !alFinal &&
      dice &&
      ((queda.split(/\s+/).length <= 3 && !/\d/.test(queda)) ||
        /^(?:si|cuando|para|como|if|when|to)\s/i.test(queda));
    if (pegada) {
      oraciones.push(`${mayuscula(queda)}, ${minuscula(dice)}`);
      puesta = true;
      continue;
    }
    queda = mayuscula(queda.replace(/^(?:aunque|si bien|although|though)\s+/i, ''));
    const fin = alFinal ? cierre : /¿[^?]*$/.test(queda) ? '?' : '.';
    oraciones.push(/[?]$/.test(queda) ? queda : `${queda}${fin}`);
  }
  return oraciones.join(' ');
}

const COMA_ZH = /\s*[，,；;]\s*/;
/** Lo mismo en chino: solo se cambia la parte falsa. */
function rearmarZh(frase: string, malas: Set<number>, dice: string): string {
  let puesta = false;
  const sale: string[] = [];
  let queda: string[] = [];
  const cerrar = () => {
    if (queda.length)
      sale.push(`${queda.join('，').replace(/^(?:但是?|不过|所以|因为|而且)\s*/, '')}。`);
    queda = [];
  };
  frase
    .trim()
    .replace(/[。.!！]+$/, '')
    .split(COMA_ZH)
    .forEach((x, i) => {
      if (!malas.has(i)) {
        queda.push(x);
        return;
      }
      cerrar();
      if (!puesta && dice) sale.push(dice);
      puesta = true;
    });
  cerrar();
  return sale.join('');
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
  const partes = (texto.normalize('NFC').match(FRASES) ?? []).filter(Boolean);
  let previo: Lugar | null = null;
  const miradas = partes.map((p) => {
    const m = p.trim() ? mirar(p.replace(VINETA, ''), ix, suya, previo) : BIEN;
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
    const nueva = dichas.has(dice) ? '' : dice;
    const queda = /[\u4e00-\u9fff]/.test(p)
      ? rearmarZh(p, m.malas, nueva)
      : rearmar(partir(p.replace(VINETA, ''), ix), m.malas, nueva);
    if (!queda) return quitar(i);
    dichas.add(dice);
    sale += `${VINETA.exec(p)?.[0] ?? ''}${queda}${/\s*$/.exec(p)?.[0] ?? ''}`;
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

/** Nombres con mayúscula detrás de «en» o «a», o delante de «todavía no»: sin la base, son los lugares. */
const NOMBRE = /(?<=\b(?:en|En|a|por|in|In) )[A-ZÁÉÍÓÚÑ]\p{L}+(?: [A-ZÁÉÍÓÚÑ]\p{L}+)*/gu;
const NOMBRE_AL_EMPEZAR = /(?<=^|\n)[A-ZÁÉÍÓÚÑ]\p{L}+(?= (?:todavía|aún) no)/gu;
const NO_ES_LUGAR = /^(?:divoox|moto|carro|envios|comida|carga|camiones|por|hoy)\b/;

/** Sin la base: la parte que niegue o anuncie una ciudad con nombre se cambia por la neutra. */
export function sinDato(texto: string, idioma: IdiomaCamila): string {
  const nfc = texto.normalize('NFC');
  const nombres = [...(nfc.match(NOMBRE) ?? []), ...(nfc.match(NOMBRE_AL_EMPEZAR) ?? [])]
    .map(sinAcentos)
    .filter((n) => !NO_ES_LUGAR.test(n));
  const ix: Indice = {
    lugares: [{ nombre: '', servicios: [] }],
    porForma: new Map(nombres.map((n) => [n, 0])),
    busca: nombres.length
      ? new RegExp(`(?<![a-z0-9@])(?:${nombres.map(escapar).join('|')})(?![a-z0-9@])`, 'g')
      : null,
  };
  let dicha = false;
  let cambio = false;
  const sale = (nfc.match(FRASES) ?? [])
    .map((p) => {
      const partes = partir(p.replace(VINETA, ''), ix);
      if (!p.trim() || CONDICION.test(` ${sinAcentos(p)}`)) return p;
      const malas = new Set(
        partes.flatMap(({ m }, i) => (/@0@|tu ciudad|your city/.test(m) && queNiega(m) ? [i] : [])),
      );
      if (!malas.size) return p;
      cambio = true;
      const queda = rearmar(partes, malas, dicha ? '' : LA_APP_TE_DICE[idioma]);
      dicha = true;
      return `${VINETA.exec(p)?.[0] ?? ''}${queda}${/\s*$/.exec(p)?.[0] ?? ''}`;
    })
    .join('');
  return cambio ? sale.trim() : texto;
}
