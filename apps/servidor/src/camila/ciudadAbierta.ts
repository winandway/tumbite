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
 * Que el servicio de una ciudad exista lo dice el CÓDIGO con la lista de la base, no el modelo:
 *  1. una respuesta que niega una ciudad abierta no sale: sale la verdad (`sinNegarCiudades`);
 *  2. al modelo no le llega ninguna respuesta vieja nuestra que la niegue: esa frase viaja corregida
 *     (`corregirHistorial`). En la base no se toca nada.
 *
 * Solo salta con una ciudad ABIERTA. Lo demás sale igual: una ciudad que no lo está, un servicio que ahí
 * de verdad está cerrado («Comida aún no está en Valencia»), otra cosa que no es la ciudad («esa función
 * no está abierta en Valencia») y lo condicional («si todavía no llegamos, te avisamos»).
 * NO escribir aquí nombres de ciudades: salen de la base.
 */
export type Mirada = {
  /** Las ciudades con algo abierto hoy. */
  ciudades: CiudadAbierta[];
  /** Ciudades de la base que hoy no tienen nada abierto (en minúsculas y sin acentos). */
  cerradas: string[];
  /** La ciudad de la cuenta, si se sabe cuál es y tiene algo abierto. */
  suya: CiudadAbierta | null;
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
    [nombre, ...nombre.split(/ y |[^\p{L}\p{N}'’ ]+/u)].map(llano).filter((x) => x.length > 3),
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

// ───────────────────────── De qué servicio se habla ─────────────────────────

/** Cómo se nombra cada servicio al hablar. */
const SERVICIOS: readonly (readonly [string, RegExp])[] = [
  ['moto', /\b(motos?|mototaxis?|motorcycles?|motorbikes?)\b|摩托/],
  ['carro', /\b(carros?|autos?|taxis?|cars?)\b|汽车|轿车/],
  ['comida', /\b(comida|restaurantes?|food|restaurants?)\b|外卖|餐厅|餐饮/],
  ['envios', /\b(envios?|paquetes?|encomiendas?|delivery|packages?|parcels?)\b|快递|包裹|寄件/],
  ['mercado', /\b(mercado|supermercados?|grocery|groceries)\b|超市|杂货/],
  ['farmacia', /\b(farmacias?|pharmacy|pharmacies)\b|药店|药品/],
  ['licores', /\b(licor|licores|liquor)\b|酒类/],
  ['agua', /\b(agua|botellon|botellones|bottled water)\b|桶装水/],
  ['carga', /\b(carga|mudanzas?|camion|camiones|cargo|moving|trucks?)\b|货运|搬家/],
  ['motocarga', /\b(motocargas?|cargo trikes?)\b/],
  ['motocarro', /\b(motocarros?|covered trikes?)\b/],
  ['ambulancia', /\b(ambulancias?|ambulances?)\b|救护车/],
];
const VIAJES = /\b(viajes?|carreras?|rides?|trips?)\b|行程|打车|叫车/;
const DE_VIAJES = ['moto', 'carro', 'motocarro'];

/** ¿Habla de un servicio que en esa ciudad de verdad está cerrado? Entonces la negación es cierta. */
function servicioCerrado(texto: string, ciudad: CiudadAbierta | null): boolean {
  const abierto = (id: string) => ciudad?.servicios.some((s) => s.id === id) ?? true;
  if (SERVICIOS.some(([id, re]) => re.test(texto) && !abierto(id))) return true;
  return VIAJES.test(texto) && !DE_VIAJES.some(abierto);
}

/** Lo que se puede negar en una ciudad abierta sin negar la ciudad. */
const OTRA_COSA = [
  /\b(funcion|funciones|opcion|opciones|modalidad|metodos?|pagos?|boton|pantalla|mapa|promocion|promociones|promo|regalos?|bonos?|cupon|cupones|descuentos?|retiros?|recargas?|saldo|registro|tu cuenta|vehiculos?)\b/,
  /\b(documentos?|papeles|licencia|oficinas?|sede|grupo|gerente|tarjetas?|efectivo|comercios?|tiendas?|llamadas?|chat|codigo|rutas?|version|horarios?|seguro|creditos?|programas?|suscripcion|empleos?|flex|plus)\b/,
  /\b(features?|options?|payments?|cash|cards?|button|screen|map|promotions?|gifts?|bonus|coupons?|discounts?|withdrawals?|top ups?|balance|your account|vehicles?|documents?|license|offices?|group|manager)\b/,
  /\b(stores?|calls?|code|routes?|insurance|programs?|subscription|jobs?)\b|功能|账户|帐户|账号|支付|付款|提现|充值|余额|奖金|礼品|优惠|车辆|证件|文件|选项|办公室|定位|位置|通知服务|推送|网络/,
];
const esOtraCosa = (t: string) => OTRA_COSA.some((re) => re.test(t));

// ───────────────────────── Cómo se niega una ciudad ─────────────────────────

type Forma = {
  re: RegExp;
  /** «X no está abierta»: hay que mirar qué es X. */
  sujeto?: true;
  /** Vale sin decir el lugar («todavía no hemos llegado»). Sin esto, tiene que nombrarlo o decir «tu ciudad». */
  sola?: true;
  /** Promete abrir: niega de rebote, aunque en la frase haya otras cosas («tu cuenta queda lista y…»). */
  promesa?: true;
};
const FORMAS: readonly Forma[] = [
  // Español
  {
    re: /\bno (esta|estan|se encuentra|aparece) (todavia |aun |ahora |hoy )?(abiert[ao]s?|activ[ao]s?|activad[ao]s?|disponibles?|habilitad[ao]s?|operativ[ao]s?|cubiert[ao]s?|funcionando|operando|lista|en servicio|en operacion)\b/,
    sujeto: true,
  },
  { re: /\b(esta|sigue|permanece) (cerrad[ao]|sin abrir|por abrir)\b/, sujeto: true },
  { re: /\bno (forma parte|es parte|esta entre)\b/, sujeto: true },
  {
    re: /\bno (hay|tenemos|existe|tiene|contamos con|cuenta con|ofrecemos|damos|prestamos) (todavia |aun )?(ningun |el |un )?(servicios?|cobertura|operacion|operaciones|divoox)\b/,
    sola: true,
  },
  { re: /\b(esta|estan|sigue|estamos) sin (servicio|cobertura)\b/ },
  { re: /\b(todavia|aun) no (hay|tenemos|salen|tiene) (viajes|carreras)\b/, sola: true },
  { re: /\bno (hay|tenemos|salen) (viajes|carreras) (todavia|aun)\b/, sola: true },
  {
    re: /\bno (operamos|funcionamos|abrimos|arrancamos|hemos (llegado|abierto|arrancado|empezado|comenzado|iniciado))\b/,
    sola: true,
  },
  {
    re: /\bno (estamos|trabajamos|llegamos)( (todavia|aun|ahi|alla|alli|aqui|en|a|hasta|abiertos|activos|disponibles|operando|funcionando|trabajando|presentes)\b|$)/,
    sola: true,
  },
  { re: /\b(todavia|aun) no en\b/ },
  {
    re: /\b(todavia|aun) no (funciona|opera|llega|abre|arranca|inicia|empieza|ha (abierto|llegado|arrancado|empezado|iniciado|comenzado))\b/,
    sujeto: true,
  },
  {
    re: /\bno (funciona|opera|llega|ha (abierto|llegado|arrancado|empezado|iniciado|comenzado))\b/,
    sujeto: true,
  },
  {
    re: /\b(cuando|apenas|en cuanto|una vez que|tan pronto|tan pronto como|hasta que) (abramos|lleguemos|arranquemos)\b/,
    sola: true,
    promesa: true,
  },
  {
    re: /\b(cuando|apenas|en cuanto|una vez que|tan pronto|tan pronto como|hasta que) (activemos|empecemos|comencemos|iniciemos|estemos)\b/,
    promesa: true,
  },
  {
    re: /\b(cuando|apenas|en cuanto|una vez que|hasta que) (divoox |el servicio |la ciudad |tu ciudad )?(abra|llegue|arranque)\b/,
    promesa: true,
  },
  {
    re: /\b(cuando|apenas|en cuanto|una vez que|hasta que) .{0,40}\beste (abiert[ao]|disponible|activ[ao]|habilitad[ao])\b/,
    promesa: true,
  },
  {
    re: /\b(abriremos|arrancaremos|llegaremos|(vamos a|estamos por|trabajando para) (abrir|arrancar|llegar)|pronto (abrimos|llegamos|arrancamos|estaremos|abrira)|proximamente|muy pronto|una de las proximas|viene despues)\b/,
    promesa: true,
  },
  // Inglés
  {
    re: /\b(isn t|aren t|is not|are not|re not|hasn t|hasn t been|not) (yet |currently |quite |still )?(open|opened|available|active|live|operational|covered|launched|started)\b/,
    sujeto: true,
  },
  { re: /\bstill closed\b/, sujeto: true },
  { re: /\b(no|without) (divoox )?services?\b(?! fees?\b)/, sola: true },
  { re: /\b(no|without) coverage\b/ },
  {
    re: /\b(don t|do not|doesn t|does not|isn t|is not|aren t) (yet |currently )?(have |offer |provide )?(any )?(service|services|coverage)\b(?! fees?\b)/,
    sola: true,
  },
  { re: /\bno (rides|trips) (there |here |are |available )*yet\b/, sola: true },
  { re: /\bno (rides|trips) (available )?in\b.*\byet\b/, sola: true },
  {
    re: /\bwe (are not|aren t|re not|haven t|have not|don t|do not) (yet |currently |still )?(in|there|open|opened|launched|arrived|reached|started|operating|operate|serving|serve|cover)\b/,
    sola: true,
  },
  {
    re: /\b(divoox|app|service) (isn t|is not|hasn t|has not|doesn t|does not) (yet |currently |still )?(in|there|arrived|reached|operating|operate|serving|serve|cover)\b/,
  },
  { re: /\bnot (yet in|in .{1,40} yet)\b/ },
  {
    re: /\b(when|once|as soon as|until) (we|divoox|service|the service) (open|opens|launch|launches|arrive|arrives|get there)\b/,
    sola: true,
    promesa: true,
  },
  {
    re: /\b(will|ll|going to|about to) (be )?(open|opening|launch|launching|arrive|arriving)\b/,
    promesa: true,
  },
  { re: /\b(coming|opening|launching) soon\b/, promesa: true },
  // Chino
  {
    re: /(还没有?|尚未|暂未|未|没有|暂无|暂不|不)[^ ]{0,6}( divoox )?(开放|开通|上线|运营|覆盖|进入|提供服务|营业|启动|推出|服务)/,
    sola: true,
  },
  {
    re: /(还没有?|尚未|暂未|没有)在.{1,40}(开放|开通|上线|运营|营业|启动|推出|服务)/,
    sola: true,
  },
  { re: /(还不能|无法|不能).{0,40}使用 ?divoox/, sola: true },
  { re: /(即将|很快会?|很快就会?|马上)[^ ]{0,6}(开放|开通|上线|推出)/, sola: true, promesa: true },
  { re: /(开放|开通|上线)(后|时|之后|的时候)/, sola: true, promesa: true },
];

const ARRANCA =
  /\b(arrancando|arranca|arrancamos|empezando|empezamos|empieza|comenzando|comenzamos|comienza|iniciando|iniciamos|inicia|starting|launching)\b|启动|起步|刚开始/;
const SOLO =
  /\b(solo|solamente|unicamente|por ahora|por el momento|de momento|only|for now)\b|只|仅|目前先/;
const OPERA =
  /\b(estamos|operamos|opera|funcionamos|funciona|trabajamos|abiert[ao]s?|disponible|servicio|in|available|open|operate|operates|operating)\b|在|开放|开通|运营/;
/** «Por ahora solo estamos en X»: niega, sin nombrarla, la ciudad de quien pregunta. */
const soloAhi = (t: string) => ARRANCA.test(t) || (SOLO.test(t) && OPERA.test(t));

/** «Si todavía no llegamos…»: no niega nada, explica qué pasa donde no estamos. */
const CONDICIONAL = [
  /\bsi\b(?!.*\b(eres|vives|estas) (de|en)\b).{0,60}\b(no|falta)\b/,
  /\bno (haya|hayan|estemos|hayamos)\b/,
  /\bif\b.{0,60}\b(not|no|isn t|aren t|haven t|hasn t|don t|doesn t)\b/,
  /(如果|若|要是|即使).{0,30}(没|未|不)/,
];
/** «Una dirección donde todavía no llegamos»: también es general, si no nombra la ciudad. */
const DONDE_NO = /\bdonde (todavia |aun )?no\b/;
const citas = /«[^»]*»|“[^”]*”/g;
const comas = /[,，;]/;

const ADVERBIOS = new Set(
  'todavia aun ahora hoy por el la momento ya actualmente lamentablemente is are it s still currently yet right now unfortunately'.split(
    ' ',
  ),
);
/** Lo que se puede decir que «no está abierto» queriendo decir la ciudad entera. */
const GENERICO =
  /(^|\b(que|porque|como|pues|because|that|since|and|y|en|in))$|\b(divoox|app|aplicacion|servicios?|plataforma|operacion|ciudad|zona|area|ahi|alla|alli|aqui|city|services?|platform|there|here)$/;
const DE_TODAS = /^(todas?|todos?|otras?|algunas|cada|all|every|other|some)\b/;
/** Después de «en»: palabras que no nombran un lugar. */
const NO_ES_LUGAR = new Set(
  'este esta estos ese esa eso tu su mi nuestra nuestro la el los las un una momento divoox moto carro servicio operacion linea breve cuanto the this that your our a an service operation touch order case general'.split(
    ' ',
  ),
);
const VINCULOS =
  /^(?:(?:la|el|los|las|the|esta|esa|tu|su|your|this|that|ciudad|zona|area|city|de|of) )*/;
const SU_CIUDAD =
  /\b(tu|su|esa|esta|la|your|that|this) (ciudad|zona|area|city)\b|\b(ahi|alla|alli|aqui|there|here)\b/;

/** «There is no service»: ese «there» no es un lugar. */
const HAY_EN_INGLES = /\bthere (is|are|isn t|aren t)\b/g;

const trozos = (frase: string) =>
  frase
    .split(/[,，、:\uff1a()（）—–]/)
    .map(llano)
    .flatMap((x) =>
      x.split(
        / (?:pero|aunque|mientras|sino|porque|asi que|but|although|while|because) | y (?=en |todavia |aun |te |ahi |arranc|empez|comenz|inici|estamos |solo |por ahora )| and (?=in |we )|但是|但|不过|而/,
      ),
    )
    .map((x) => x.trim())
    .filter(Boolean);

/** El lugar del que habla el trozo al negar: una ciudad abierta, otro sitio, o ninguno. */
function lugarDelTrozo(trozo: string, desde: number, m: Mirada): CiudadAbierta | 'otro' | null {
  const abiertas = nombradas(trozo, m);
  for (const x of ` ${trozo} `.matchAll(/(?<= )(en|in|hasta|a|to)(?= )/g)) {
    // El espacio de delante corre todo un lugar: `x.index` ya es la posición de la palabra + 1.
    const inicio = x.index + x[0].length;
    if (inicio <= desde) continue;
    const resto = trozo.slice(inicio);
    if (DE_TODAS.test(resto)) return 'otro';
    const vinculo = VINCULOS.exec(resto)?.[0].length ?? 0;
    const dicha = abiertas.find((n) => n.en === inicio || n.en === inicio + vinculo);
    if (dicha) return dicha.ciudad;
    const palabra = resto.split(' ')[0] ?? '';
    if (/^(en|in)$/.test(x[0]) && palabra && !NO_ES_LUGAR.has(palabra)) return 'otro';
  }
  const antes = abiertas.filter((n) => n.en < desde).at(-1) ?? abiertas[0];
  if (m.cerradas.some((n) => posicion(trozo, n) > (antes?.en ?? -1))) return 'otro';
  if (antes) return antes.ciudad;
  const previo = / (?:en|in) ([^ ]+)/.exec(` ${trozo.slice(0, desde)}`)?.[1];
  return previo && !NO_ES_LUGAR.has(previo) ? 'otro' : null;
}

/** De «X no está abierta»: X si es una ciudad, true si es Divoox o el servicio, false si es otra cosa. */
function deQueHabla(antes: string, m: Mirada): CiudadAbierta | boolean {
  const palabras = antes.split(' ').filter(Boolean);
  while (palabras.length && ADVERBIOS.has(palabras.at(-1) ?? '')) palabras.pop();
  const cola = palabras.join(' ');
  const ultima = nombradas(cola, m).at(-1);
  if (ultima?.fin === cola.length) {
    // «El conductor de X no está disponible» no habla de la ciudad; «el servicio de X», sí.
    const previo = cola.slice(0, ultima.en).trim();
    if (!/\b(de|of|en|in)$/.test(previo)) return ultima.ciudad;
    return deQueHabla(previo.replace(/ ?\b(de|of|en|in)$/, ''), m) !== false && ultima.ciudad;
  }
  const ultimaPalabra = palabras.at(-1) ?? '';
  return (
    GENERICO.test(cola) ||
    VIAJES.test(ultimaPalabra) ||
    SERVICIOS.some(([, re]) => re.test(ultimaPalabra))
  );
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

const TU_CIUDAD = /\b(tu|su|your) (ciudad|zona|area|city)\b/;
/** La ciudad de la que se habla sin nombrarla: la que dijo la persona o, si no dijo otra, la suya. */
function laDeQuienEscribe(trozo: string, dicho: string, m: Mirada): CiudadAbierta | null {
  const dicha = nombradas(llano(dicho), m).at(-1)?.ciudad;
  if (!nombraOtroLugar(dicho, m)) return dicha ?? m.suya;
  // «Vivo en Carabobo» no es una ciudad, pero «tu ciudad» sigue siendo la de su cuenta.
  const cerrada = m.cerradas.some((n) => posicion(llano(dicho), n) >= 0);
  return TU_CIUDAD.test(trozo) && !dicha && !cerrada ? m.suya : null;
}

/** «En X, por ahora, …»: la ciudad que quedó en un trozo corto de antes que no afirma nada. */
function temaDe(antes: string[], m: Mirada): CiudadAbierta | undefined {
  for (const t of [...antes].reverse()) {
    if (t.split(' ').length > 6 || OPERA.test(t)) return undefined;
    const dicha = nombradas(t, m).at(-1);
    if (dicha) return dicha.ciudad;
  }
  return undefined;
}

/** Qué ciudad abierta niega una frase nuestra. `ciudad: null` = no se sabe cuál (en chino, traducida). */
function negadaEn(
  frase: string,
  dicho: string,
  todas: Mirada,
): { ciudad: CiudadAbierta | null } | null {
  // Lo que va entre comillas es un texto de la app, no algo que Camila afirme.
  const limpia = frase.replace(citas, ' ');
  const entera = llano(limpia);
  if (!entera) return null;
  if (limpia.split(comas).some((x) => CONDICIONAL.some((re) => re.test(llano(x))))) return null;
  const m = sinHomonimas([entera, llano(dicho)], todas);
  if (!m.ciudades.length) return null;
  if (DONDE_NO.test(entera) && !nombradas(entera, m).length) return null;
  const chino = esChino(frase);
  const lista = trozos(limpia);
  for (const [i, trozo] of lista.entries())
    for (const forma of FORMAS) {
      const x = forma.re.exec(trozo);
      if (!x) continue;
      const cerca = forma.promesa
        ? `${x[0]} ${trozo
            .slice(x.index + x[0].length)
            .trim()
            .split(' ')
            .slice(0, 4)
            .join(' ')}`
        : trozo;
      if (esOtraCosa(cerca)) continue;
      const antes = trozo.slice(0, x.index);
      const sujeto = forma.sujeto ? deQueHabla(antes, m) : true;
      if (!sujeto) continue;
      const lugar = sujeto === true ? lugarDelTrozo(trozo, x.index, m) : sujeto;
      if (lugar === 'otro') continue;
      let ciudad = lugar;
      if (!ciudad) {
        const suCiudad = SU_CIUDAD.test(trozo.replace(HAY_EN_INGLES, ''));
        // «En Valencia, todavía no hay servicio»: el lugar quedó en el trozo de antes.
        const tema = suCiudad ? undefined : temaDe(lista.slice(0, i), m);
        // «¿Ya abrieron en X?» «Todavía no está abierta».
        const contesta = /\babiert|\bopen/.test(x[0]) && antes.trim().split(' ').length < 3;
        if (!tema && !suCiudad && !forma.sola && !(contesta && nombradas(llano(dicho), m).length))
          continue;
        if (!tema && chino) {
          // La ciudad puede ir traducida: no se adivina cuál es, se contesta con las de la base.
          if (nombraOtroLugar(dicho, m) || servicioCerrado(trozo, m.suya)) continue;
          return { ciudad: null };
        }
        ciudad = tema ?? laDeQuienEscribe(trozo, dicho, m);
      }
      if (!ciudad || servicioCerrado(trozo, ciudad)) continue;
      // «Todavía no está disponible en Valencia», a secas, contesta por lo que la persona preguntó.
      const aSecas = forma.sujeto && !nombradas(antes, m).length;
      if (aSecas && servicioCerrado(llano(dicho), ciudad)) continue;
      return { ciudad };
    }
  // «Estamos arrancando en X y Y», y quien pregunta es de otra ciudad que también está abierta.
  if (!soloAhi(entera) || esOtraCosa(entera)) return null;
  const dichas = nombradas(entera, m);
  const deEl = laDeQuienEscribe(entera, dicho, m);
  if (!dichas.length || !deEl || dichas.some((n) => n.ciudad.nombre === deEl.nombre)) return null;
  return servicioCerrado(entera, deEl) ? null : { ciudad: deEl };
}

/** Las frases de un texto con lo que las separa: [frase, separador, frase, separador…]. */
const enFrases = (texto: string) =>
  texto.split(/((?<=[.!?…;])\s+|(?<=[。！？；\uff01\uff1f])|\n+)/).map((x) => x ?? '');

/** Las ciudades abiertas que niega una respuesta nuestra (null = no se sabe cuál). Vacío = ninguna. */
export function ciudadesNegadas(texto: string, dicho: string, m: Mirada): (CiudadAbierta | null)[] {
  const negadas = new Set<CiudadAbierta | null>();
  for (const [i, frase] of enFrases(texto).entries()) {
    const n = i % 2 ? null : negadaEn(frase, dicho, m);
    if (n) negadas.add(n.ciudad);
  }
  return [...negadas];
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
export function verdadDeCiudad(
  negada: CiudadAbierta | null,
  idioma: IdiomaVerdad,
  m: Mirada,
): string {
  const ciudad = negada ?? m.suya;
  if (!ciudad) {
    const nombres = m.ciudades.map((c) => c.nombre);
    if (idioma === 'zh') return `Divoox 目前已在以下城市开通\uff1a${nombres.join('、')}。`;
    return idioma === 'en'
      ? `Today Divoox is open in: ${nombres.join(', ')}.`
      : `Hoy Divoox funciona en: ${nombres.join(', ')}.`;
  }
  if (idioma === 'zh')
    return `Divoox 已在 ${ciudad.nombre} 开通\uff1a${ciudad.servicios.map((s) => SERVICIO_ZH.get(s.id) ?? s.en).join('、')}。`;
  const servicios = new Intl.ListFormat(idioma, { type: 'conjunction' }).format(
    ciudad.servicios.map((s) => (idioma === 'en' ? s.en : s.es)),
  );
  return idioma === 'en'
    ? `Divoox is already open in ${ciudad.nombre}: ${servicios}.`
    : `Divoox ya funciona en ${ciudad.nombre}: ${servicios}.`;
}

const EN_INGLES = /\b(is|are|isn t|aren t|not|we|the|when|once|yet|only|service)\b/;
/** El texto con cada frase que niega una ciudad abierta cambiada por la verdad. Lo demás queda igual. */
export function corregirFrases(texto: string, dicho: string, m: Mirada): string {
  const partes = enFrases(texto);
  const dichas = new Set<string>();
  let salida = '';
  for (let i = 0; i < partes.length; i += 2) {
    const frase = partes.at(i) ?? '';
    const separador = partes.at(i + 1) ?? '';
    const n = negadaEn(frase, dicho, m);
    let sale = frase;
    if (n) {
      const idioma = esChino(frase) ? 'zh' : EN_INGLES.test(llano(frase)) ? 'en' : 'es';
      sale = verdadDeCiudad(n.ciudad, idioma, m);
      if (dichas.has(sale)) continue;
      dichas.add(sale);
    }
    salida += sale + separador;
  }
  return salida.trim();
}

/** Si un texto no tiene ninguna forma de negar, no hace falta mirar la base. */
const puedeNegar = (texto: string) =>
  [...trozos(texto), llano(texto)].some((t) => FORMAS.some((f) => f.re.test(t)) || soloAhi(t));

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
  if (!personaId || m.suya || nombraLugar(dicho, m)) return dicho;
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
 * La respuesta que va a salir. Si niega una ciudad abierta, sale la verdad en su lugar: por chat, el
 * mensaje entero; con `soloLaFrase` (un correo con varias preguntas, un reporte de fallo en marcha), solo
 * esa frase. `cambio` dice si se cambió (la verdad puede nombrar la ciudad de la cuenta).
 */
export async function sinNegarCiudades(
  c: Pick<Contexto, 'db' | 'env' | 'persona' | 'idioma' | 'chino' | 'sinCuenta' | 'pregunta'>,
  respuesta: string,
  soloLaFrase: boolean,
): Promise<{ texto: string; cambio: boolean }> {
  const igual = { texto: respuesta, cambio: false };
  if (!puedeNegar(respuesta)) return igual;
  const m = await mirarCiudades(c.db, c.env, c.persona.usuario_id);
  if (!m) return igual;
  const dicho = await deQueLugarHabla(c.db, c.pregunta, c.sinCuenta ? null : c.persona.id, m);
  const negadas = ciudadesNegadas(respuesta, dicho, m);
  if (!negadas.length) return igual;
  console.warn('camila/ciudadAbierta: una respuesta negaba una ciudad abierta y se corrigió');
  const idioma = c.chino ? 'zh' : c.idioma;
  const texto = soloLaFrase
    ? corregirFrases(respuesta, dicho, m)
    : [...new Set(negadas.map((x) => verdadDeCiudad(x, idioma, m)))].join('\n\n');
  return { texto, cambio: true };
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
