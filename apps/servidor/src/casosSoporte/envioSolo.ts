import { correosEquipo } from '../avisosEquipo';
import { pideHumano, preguntaSiEsHumana } from '../camila/identidad';
import { enviarCorreo } from '../correo';
import type { Env } from '../env';
import { ES_SOLA, LO_ABRIO, notaDeSola, notaInterna } from './casos';
import {
  type CuentaLeida,
  type explicacion,
  motivosDeDinero,
  TEMA_EXPLICA,
} from './explicarDinero';
import { type CasoPublico, numeroDeCaso } from './publico';

/**
 * C-CASOS-SOPORTE-SOLO (30 dic 2026, Richard: «yo quiero que este flujo se automatice») — todos los
 * países. La respuesta que preparó la IA sale sola únicamente si es informativa y no queda ninguna duda.
 * - Explicar dinero sí puede salir, con frases que escribe el código; moverlo, decidirlo o prometerlo, nunca
 *   (31 dic 2026, Richard: «Sí, solo explicar»; `explicarDinero.ts`).
 * - Identidad, sanciones, precios, seguridad de personas y legal NUNCA salen solos: lo dice el
 *   modelo Y lo comprueba el código por las palabras del caso. Basta con que uno de los dos lo vea.
 * - Tampoco la pérdida de ubicación, mientras no esté resuelta de verdad.
 * - Tampoco si algo queda de nuestro lado, si promete, si no se sabe de dónde salió o si trae un aviso.
 * - Lo que afirma algo pasa además por una segunda revisión independiente; si no la da por buena, no sale.
 * - Lo que se detiene queda listo para el equipo, que se entera por correo en el momento. A la gerencia ya
 *   le salió el acuse al escribir («anotamos lo que nos escribiste», «el equipo lo revisa»).
 */
export const SOLAS_SEGUIDAS = 3;
export const SOLAS_POR_DIA = 60;
/** Quién firma en la bitácora lo que salió solo. */
export const QUIEN_SOLA = 'camila:sola';
const CLAVE_INTERRUPTOR = 'casos_envio_solo';

/** Lo único que puede salir solo. Lo demás que diga el modelo, o nada, espera al equipo. */
const TEMAS_LIBRES = new Set(['informativo', 'como_se_hace', 'sin_aclarar', TEMA_EXPLICA]);
export const TEMAS = [
  'informativo',
  'como_se_hace',
  'sin_aclarar',
  TEMA_EXPLICA,
  'dinero',
  'identidad',
  'sancion',
  'precio',
  'seguridad',
  'legal',
  'otro',
];
export const FUENTES = ['cuenta', 'guia', 'resuelto', 'hecho', 'pregunta', 'ninguna'];

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/* eslint-disable security/detect-unsafe-regex -- listas de palabras fijas, sin repeticiones anidadas, sobre un texto con tope */
const DELICADO: [string, RegExp][] = [
  [
    'dinero',
    /\b(pag(o|os|ue|uen|a|an|ar|aron|amos|ado|ada|ados|adas|aste|aria)|pagomovil|recarg\w*|retir(o|os|e|ar|aron|ado|ada)|sald(o|os|ar)|comision\w*|reembols\w*|devol(ver|vieron|ucion\w*|uci\w*)|devuel\w*|acredit\w*|cobr\w*|dinero|plata|bolivar(es)?|bs|dolar(es)?|usd|soles|pesos|deud\w*|deb(e|en|ito|itaron) \d+|transfer\w*|comprobante\w*|deposit\w*|billetera|wallet|gananci\w*|bono|bonos|cupon(es)?|regalo\w*|premio\w*|fondo|fondos|factur\w*|banco|bancari\w*|tarjeta\w*|yape|plin|zelle|efectivo|descont\w*|abon(o|os|ar|ado|ados|aron|an)|lucas|verdes|(un|por|el|su|sus|mi|mis|hizo|hice|mando|mande|envio|envie) (\d+ )?pm|pm de|consign\w*|daviplata|nequi|bancolombia|quincena|cuota\w*|prestamo\w*|monto\w*|vuelto|(me|le|les|nos) (quit|sac|rebaj|debe|descont)\w*|(lo|la) regres\w*|(cae|caido|cayo) (lo|la plata|nada)|lo de la semana|paid|pay|pays|paying|payment\w*|payout\w*|refund\w*|money|cash|balance|top.?up|commission\w*|charge[ds]?|earnings|bonus|coupon\w*|bank|cards?|owes?|owed|debt|billed|billing|overcharg\w*|salary|wage\w*)\b|\$/,
  ],
  [
    'identidad',
    /\b(cedula\w*|identidad|identific\w*|licencia\w*|pasaporte\w*|documento\w*|papeles|verificaci\w*|selfie|antecedentes|contrasen\w*|clave|claves|suplant\w*|hacke\w*|rif|identity|license\w*|passport\w*|documents?|verification|password\w*|hacked|dni|id|declined|someone else|impersonat\w*|otra persona|huella|(cambi\w*|actualiz\w*|correg\w*|corrij\w*) (el|la|su|mi|los|de)? ?(telefono|celular|numero|correo|nombre|cuenta|datos)|(telefono|celular|numero|correo|nombre)( de \w+)? (esta |es |quedo )?(mal|equivocad\w*|viejo|incorrect\w*)|(usa|usan|usando|prest\w*|vend\w*) (la|su|mi|una) cuenta|(change|update|wrong) (the |his |her |my |their )?(phone|number|email|name))\b|\b(aprueb\w*|aprob\w*|rechaz\w*|approv\w*|reject\w*)\b/,
  ],
  [
    'sancion',
    /\b(sancion\w*|suspend\w*|suspens\w*|bloque\w*|desbloque\w*|expuls\w*|vetar|vetad\w*|castig\w*|desactiv\w*|insult\w*|groser\w*|queja\w*|denunci\w*|acos\w*|fraude\w*|estaf\w*|tramp\w*|robo de cuenta|(sac|elimin|borr)\w* (a|al|del?|la cuenta|su cuenta)|ban|banned|block\w*|unblock\w*|harass\w*|complain\w*|scam\w*|delete (the|his|her|their) account|cerr(aron|ada|ado|ar) (la|su|mi|le la)? ?cuenta|cuenta (cerrada|suspendida)|inhabilit\w*|deshabilit\w*|penaliz\w*|restring\w*|reclam\w*|maltrat\w*|irrespet\w*|deactivat\w*|disabled|kicked|terminated)\b/,
  ],
  [
    'precio',
    /\b(preci\w*|tarif\w*|cuest\w*|costo\w*|cuanto (vale|sale|cuesta)|barat\w*|descuent\w*|promoci\w*|promo|price\w*|pricing|fares?|rates?|costs?|discount\w*|cheap\w*)\b/,
  ],
  [
    'seguridad',
    /\b(accident\w*|choc(o|ar|aron|amos)|choque\w*|rob(o|os|ar|aron|ada|ado|ados)|asalt\w*|atrac\w*|arma|armas|armad\w*|amenaz\w*|polici\w*|herid\w*|golpe\w*|agred\w*|agresi\w*|violen\w*|viola\w*|secuestr\w*|panico|emergenc\w*|peligr\w*|muert\w*|murio|fallec\w*|hospital\w*|desaparec\w*|sangr\w*|crash\w*|robbed|robbery|stolen|assault\w*|weapons?|gun|threat\w*|police|injur\w*|hurt|kidnap\w*|emergency|danger\w*|dead|died|cuchill\w*|navaja\w*|machete\w*|pistol\w*|dispar\w*|balead\w*|tiros?|atropell\w*|retenid\w*|no aparece desde|indebid\w*|manose\w*|abus\w*|sexual\w*|ataca\w*|atac(o|aron)|ataque\w*|persig\w*|miedo|borrach\w*|ebri(o|a|os)|(?<!(ha|he|han|has|hemos|habia|haya) )tomado|drog(a|as|ado|ada)|enferm\w*|desmay\w*|infart\w*|ambulanci\w*|mat(o|ar|aron)|suicid\w*|incendi\w*|se cayo de|volc(o|aron)|menor de edad|mugged|knife|stab\w*|shot|shoot\w*|attack\w*|drunk|(?<!(button|icon|option|menu|tab|screen|sound)s? (is |are |was )?)missing(?! from the (screen|app|menu))|scared|unsafe|accidents?)\b/,
  ],
  [
    'legal',
    /\b(abogad\w*|demand(a|ar|as|aron|o)|juici\w*|tribunal\w*|juez|fiscal\w*|contrato\w*|ley|leyes|legal\w*|impuest\w*|seniat|alcaldia|gobernacion|ministerio|permisos? (de|del|municipal\w*)(?! (la |las |los )?(ubicacion|app|aplicacion|avisos|notificaciones|camara|fotos|bateria|telefono)\b)|multa\w*|poliza\w*|aseguradora\w*|privacidad|datos personales|marca registrada|lawyer\w*|attorney\w*|lawsuit\w*|sue|sued|court|contracts?|tax|taxes|laws?|privacy|insurance|fine|fined|guardia|citacion\w*|citatorio\w*|transito|alcabala|reten|sindicat\w*|notari\w*|(borr|elimin)\w* (mis|sus|los|todos)( \w+)? ?datos|delete (my|his|her|their) data|subpoena\w*|gdpr)\b/,
  ],
];
/* eslint-enable security/detect-unsafe-regex */
const PIDE_LLAMADA =
  /\b((que|necesito que) (alguien )?(me|nos|lo|la|le) llam\w+|llam(ame|enme|eme|enos)|hablar con (alguien|ustedes|una persona)|call (me|us|him|her)|speak (to|with))\b/;
/** De qué cosas delicadas habla un texto. Se equivoca a propósito hacia el lado de esperar al equipo. */
export function delicados(texto: string): string[] {
  const t = plano(texto);
  return [
    ...DELICADO.filter(([, r]) => r.test(t)).map(([m]) => m),
    ...(preguntaSiEsHumana(texto) || pideHumano(texto) || PIDE_LLAMADA.test(t) ? ['persona'] : []),
  ];
}

const PROMESA =
  /\b(vamos a|voy a|van a|estamos (revisando|trabajando|viendo|resolviendo|mirando)|va a (escribir|llamar|avisar|quedar|contactar|responder|llegar)|el (lunes|martes|miercoles|jueves|viernes|sabado|domingo)|en la (tarde|noche|semana)|(te|les|lo|la|los|las|se) (avis|llam|escrib|revis|arregl|activ|resolv|confirm|contact)(o|amos|imos|emos|aremos|iremos|eremos|ara|ira|eran|aran)|haremos|estaremos|quedara|estara|en (las proximas|unas|pocas|\d+) (horas|dias)|hoy mismo|manana|pronto|enseguida|en breve|we will|we ll|we (are|re) going to|you (will|ll) (get|receive|have)|on (monday|tuesday|wednesday|thursday|friday)|will be|soon|tomorrow|shortly|within)\b/;
/** ¿Promete algo que nadie ha hecho? */
export const promete = (texto: string) =>
  // El nombre de un botón o de una tarjeta («Vamos a probar…») no es una promesa nuestra.
  PROMESA.test(
    plano(texto)
      .replace(/«[^»]*»/g, ' ')
      .replace(/['’]/g, ' '),
  );

/**
 * Perder la ubicación o desconectarse solo: hay mejoras publicadas, pero NO está resuelto (30 dic 2026).
 * Una guía que diga «funciona con la pantalla apagada» sería decirle que ya quedó. Se quita de aquí cuando
 * esté medido en producción.
 */
const SIN_RESOLVER =
  /\b(ubicacion\w*|gps|rastreo|senal|pantalla apagada|segundo plano|se (me |le |les )?desconect\w*|desconectad\w*|location|disconnect\w*|background|offline|fuera de linea|sin conexion|(no|ni) (lo|la|me) sigue)\b/;
/**
 * C-CASOS-SOPORTE-LECTURAS (31 dic 2026): la tarjeta de un conductor en el panel no es una de pagar (C-28).
 * Solo la frase entera de escribirle o llamarle «desde la tarjeta»: que el texto hable del panel no basta,
 * porque «reviso el panel: le pasaron doble en la tarjeta» es dinero (visto por el revisor).
 */
export const sinPalabrasDePantalla = (t: string) =>
  t.replace(
    /\b(escrib(?:ir|irle|irles)|llamar(?:le|lo|la|los)?)( (?:o|y|ni) (?:escribirle|llamarle|llamarlo|escribir|llamar))?( al conductor| a (?:un|ese|cada) conductor)? desde (?:la|esa|su|cada)(?: misma)? tarjeta\b(?! (?:de(?:l| la)? (?:pasajer|client|credito|crédito|debito|débito|banco)))/gi,
    '$1$2$3 ',
  );
/** En lo que escribimos nosotros: «la tarjeta de arriba del inicio» y «toca «Llamar» en su tarjeta». */
export const sinTarjetasDePantalla = (t: string) =>
  sinPalabrasDePantalla(
    t
      .replace(/\btarjeta(?= (de arriba|del inicio|«|que (dice|sale|aparece)))/gi, ' ')
      .replace(
        /(«(?:WhatsApp|Llamar|Ya lo contacté|Cerrar el viaje trabado)») en (?:su|la|esa) tarjeta\b/g,
        '$1',
      ),
  );

const DICE_QUE_MIRO =
  /\b(revisamos|comprobamos|verificamos|vimos|vemos|miramos|encontramos|consultamos|buscamos|(nos|en su cuenta|en la cuenta) aparece|confirmamos|we (checked|reviewed|looked|found|see|verified|confirmed))\b/;

export type ParaDecidir = {
  tema: string;
  fuente: string;
  /** Lo que recibiría la gerencia. */
  publico: string;
  falta: string;
  teToca: string;
  /** Lo que el modelo leyó en las capturas. */
  capturas: string;
  /** Lo que escribió la gerencia en el caso, con su resumen. */
  escrito: string;
  /** La única cuenta que miró; vacío si no miró ninguna o miró varias. */
  cuenta?: CuentaLeida | undefined;
  /** Los mensajes de la gerencia, sin el resumen. */
  mensajes?: string;
  /** La explicación de dinero que escribió el código. */
  sale?: ReturnType<typeof explicacion>;
  /** Lo que de verdad tuvo delante el modelo. */
  hay: { cuenta: boolean; guia: boolean; resuelto: boolean; capturas: boolean };
  /** Alguna captura o archivo de este mensaje no se pudo leer. */
  sinLeer: boolean;
  otraDireccion: boolean;
};

/** Por qué NO sale sola. Vacío: puede salir. */
export function motivosParaEsperar(caso: CasoPublico, d: ParaDecidir): string[] {
  const motivos = new Set<string>(
    delicados(
      `${sinPalabrasDePantalla(`${caso.resumen}\n${d.escrito}`)}\n${sinTarjetasDePantalla(d.publico)}\n${d.capturas}`,
    ),
  );
  if (SIN_RESOLVER.test(plano(`${caso.resumen}\n${d.escrito}\n${d.capturas}`)))
    motivos.add('sin_resolver');
  if (caso.tipo === 'recarga' || caso.tipo === 'retiro') motivos.add('dinero');
  // Explicar no es decidir: lo de dinero se cambia por los motivos que de verdad queden, si queda alguno.
  if (motivos.delete('dinero') || d.tema === TEMA_EXPLICA)
    for (const m of motivosDeDinero({
      tema: d.tema,
      fuente: d.fuente,
      tipo: caso.tipo,
      resumen: caso.resumen,
      mensajes: d.mensajes ?? '',
      capturas: d.hay.capturas,
      cuenta: d.cuenta,
      sale: d.sale ?? null,
    }))
      motivos.add(m);
  if (caso.tipo === 'verificacion') motivos.add('identidad');
  if (caso.urgencia === 'alta') motivos.add('urgente');
  if (!TEMAS_LIBRES.has(d.tema)) motivos.add('tema');
  // Lo que no se entiende solo puede preguntar.
  if (d.tema === 'sin_aclarar' && d.fuente !== 'pregunta') motivos.add('tema');
  if (d.falta.trim()) motivos.add('falta');
  if (promete(d.publico)) motivos.add('promesa');
  if (d.sinLeer) motivos.add('archivo');
  if (d.otraDireccion) motivos.add('otra_direccion');
  // De dónde salió se comprueba: no basta con que lo diga.
  const respaldo =
    (d.fuente === 'cuenta' && d.hay.cuenta) ||
    (d.fuente === 'guia' && d.hay.guia) ||
    (d.fuente === 'resuelto' && d.hay.resuelto) ||
    // Los HECHOS van en todos los casos; que la respuesta se quede en ellos lo mira la segunda revisión.
    d.fuente === 'hecho' ||
    (d.fuente === 'pregunta' && Boolean(d.teToca.trim()));
  if (!respaldo) motivos.add('sin_fuente');
  if (DICE_QUE_MIRO.test(plano(d.publico)) && !d.hay.cuenta && !d.hay.capturas)
    motivos.add('sin_mirar');
  return [...motivos];
}

/** Lo que se le dice a quien no tiene que hacer nada: puede contestar si no le quedó claro. */
export const CIERRE_SOLA = {
  es: 'Si con esto quedó claro, no tienes que hacer nada. Si no, responde a este mismo correo con tus palabras y seguimos.',
  en: 'If this answers it, you don’t need to do anything. If not, reply to this email in your own words and we’ll keep going.',
} as const;

// ───────────────────────── el interruptor, los topes y la marca

/** Nace encendido: es la orden. */
export async function envioSoloEncendido(db: D1Database) {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_INTERRUPTOR)
    .first<{ valor: string }>();
  return f?.valor !== '0';
}
export async function ponerEnvioSolo(db: D1Database, encendido: boolean) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_INTERRUPTOR, encendido ? '1' : '0')
    .run();
}

/** Los topes: seguidas en ese caso (una respuesta del equipo las pone en cero) y de todo el día. */
export async function topesDeEnvio(db: D1Database, casoId: string): Promise<string[]> {
  const f = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM casos_soporte_publico n
                WHERE n.caso_id = ?1 AND n.autor = 'equipo' AND ${ES_SOLA('n')}
                  AND NOT EXISTS (SELECT 1 FROM casos_soporte_publico e
                        WHERE e.caso_id = ?1 AND e.autor = 'equipo' AND e.estado <> 'recibido'
                          AND NOT ${ES_SOLA('e')}
                          AND (e.creado_en, e.rowid) > (n.creado_en, n.rowid))) AS seguidas,
              (SELECT COUNT(*) FROM casos_soporte_borradores
                WHERE estado IN ('usado', 'corregido') AND quien = ?2
                  AND resuelto_en > datetime('now', '-1 day')) AS dia`,
    )
    .bind(casoId, QUIEN_SOLA)
    .first<{ seguidas: number; dia: number }>();
  return [
    ...(Number(f?.seguidas ?? 0) >= SOLAS_SEGUIDAS ? ['seguidas'] : []),
    ...(Number(f?.dia ?? 0) >= SOLAS_POR_DIA ? ['tope_dia'] : []),
  ];
}

/** Salió sola: queda marcada en la bitácora. El caso espera a la gerencia solo si el correo le llegó. */
export async function marcarSola(db: D1Database, casoId: string, por: string, llega: boolean) {
  await db.batch([
    notaDeSola(
      db,
      casoId,
      QUIEN_SOLA,
      `Esta respuesta salió sola${llega ? '' : ', pero el correo no le llegó'}. ${por}`,
    ),
    db
      .prepare(
        `UPDATE casos_soporte SET estado = ?2 WHERE id = ?1 AND estado IN ('en_proceso', 'esperando_gerente')
            AND (SELECT n.autor FROM casos_soporte_publico n WHERE n.caso_id = ?1 AND n.autor <> 'camila'
                  ORDER BY n.creado_en DESC, n.rowid DESC LIMIT 1) = 'equipo'`,
      )
      .bind(casoId, llega ? 'esperando_gerente' : 'en_proceso'),
  ]);
}

/** La última respuesta del equipo en ese caso, si salió sola y nadie la ha corregido. */
export async function solaPorCorregir(db: D1Database, casoId: string) {
  return db
    .prepare(
      `SELECT b.id FROM casos_soporte_borradores b
        WHERE b.caso_id = ?1 AND b.estado = 'usado' AND b.quien = ?2
          AND (SELECT ${ES_SOLA('n')} FROM casos_soporte_publico n
                WHERE n.caso_id = ?1 AND n.autor = 'equipo'
                ORDER BY n.creado_en DESC, n.rowid DESC LIMIT 1) = 1
        ORDER BY b.resuelto_en DESC, b.rowid DESC LIMIT 1`,
    )
    .bind(casoId, QUIEN_SOLA)
    .first<{ id: string }>();
}
/** El equipo dijo que estuvo mal: lo que mandó en su lugar es lo que la IA ve en los casos siguientes. */
export async function corregirSola(
  db: D1Database,
  casoId: string,
  borradorId: string,
  final: string,
  quien: string,
) {
  await db.batch([
    db
      .prepare(
        "UPDATE casos_soporte_borradores SET estado = 'corregido', final = ? WHERE id = ? AND estado = 'usado'",
      )
      .bind(final.slice(0, 4000), borradorId),
    notaInterna(db, casoId, quien, 'Corrigió la respuesta que salió sola.'),
  ]);
}

// ───────────────────────── el aviso al equipo de lo que se detuvo

const EN_PALABRAS: Record<string, string> = {
  dinero: 'habla de dinero',
  reclamo_dinero: 'habla de dinero y no es solo una pregunta de por qué',
  decide_dinero: 'la respuesta decide o insinúa algo de dinero',
  cifra: 'no quedó claro qué movimientos lo explican',
  no_cuadra: 'esa cuenta no se leyó completa, está en revisión o no cuadra',
  identidad: 'habla de identidad o de una aprobación',
  sancion: 'habla de una sanción o una queja',
  precio: 'habla de precios',
  seguridad: 'habla de la seguridad de una persona',
  legal: 'habla de algo legal',
  persona: 'pide o pregunta por una persona',
  sin_resolver: 'habla de la ubicación o de desconectarse, que todavía se está resolviendo',
  urgente: 'es urgente',
  falta: 'queda algo de nuestro lado',
  promesa: 'promete algo',
  archivo: 'trae un archivo que no se pudo leer',
  otra_direccion: 'escribió alguien desde otra dirección',
  seguidas: 'ya salieron varias seguidas en ese caso',
  tope_dia: 'se llegó al tope del día',
  delicado: 'la segunda revisión vio un tema delicado',
  sin_correo: 'quedó escrita en el caso, pero el correo no le llegó',
  dudosa: 'la segunda revisión no la dio por buena',
  sin_respuesta: 'la IA no logró prepararla',
  solo_personas: 'pidió que la atienda una persona',
};
export const motivoEnPalabras = (m: string) =>
  new Map(Object.entries(EN_PALABRAS)).get(m) ?? 'hay algo que comprobar';

/** Un correo por mensaje detenido. Si el caso se acaba de abrir, ese aviso ya salió. */
export async function avisarDetenida(
  env: Env,
  db: D1Database,
  caso: CasoPublico,
  motivos: string[],
) {
  // La que falló al salir se avisa siempre: el caso ya no está en «Sin responder».
  const sinCorreo = motivos.includes('sin_correo');
  try {
    const recien = await db
      .prepare(
        `SELECT 1 AS si FROM casos_soporte c WHERE c.id = ?1 AND c.creado_en > datetime('now', '-10 minutes')
            AND ${LO_ABRIO}
            AND (SELECT COUNT(*) FROM casos_soporte_publico n WHERE n.caso_id = ?1 AND n.autor = 'gerente') <= 1`,
      )
      .bind(caso.id)
      .first();
    if (recien && !sinCorreo) return;
    const destinos = await correosEquipo(env, 'sistema');
    const porque = [...new Set(motivos.map(motivoEnPalabras))].join(', ');
    const salidas = await Promise.all(
      destinos.map((para) =>
        enviarCorreo(env, {
          de: 'avisos',
          para,
          asunto: `${numeroDeCaso(caso.numero)} espera tu respuesta · ${caso.ciudad || caso.codigo}`,
          texto: [
            `${caso.codigo} escribió en el caso ${numeroDeCaso(caso.numero)}: ${caso.resumen}`,
            sinCorreo ? `La respuesta ${porque}.` : `La respuesta no salió sola: ${porque}.`,
            sinCorreo
              ? 'Está en el panel, en Casos. Búscalo por su número y escríbele por otra vía.'
              : 'Está en el panel, en Casos, en el grupo «Sin responder».',
          ].join('\n\n'),
          idioma: 'es',
          prioridad: 'normal',
          tipo: 'caso_soporte_equipo',
          historial: false,
        }),
      ),
    );
    if (!salidas.some((s) => s?.ok))
      console.error(`casos de soporte: ${numeroDeCaso(caso.numero)} detenida y ningún aviso salió`);
  } catch (e) {
    console.error('casos de soporte: el aviso de una respuesta detenida no salió', String(e));
  }
}
