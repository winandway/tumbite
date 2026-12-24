import { normalizar } from './conocimiento';
import { esCasoDeDinero } from './dinero';

/**
 * C-CAMILA-COMPRUEBA (23 dic 2026, orden de Richard por Gerencia: «se tiene que automatizar… puede ver
 * si lo que está preguntando el usuario es real o no») — todos los países.
 *
 * De qué se queja la persona, por palabras y sin IA: las carreras que no le llegan, un viaje o pedido
 * que salió mal, o dinero que no ve. Es una función pura: quien consulta la cuenta es `comprobar.ts`.
 */

const LLEGA =
  '(?:lleg(?:a|an|o|aron|ado|ue|uen|ando|aba)|sal(?:e|en|io|ieron|ido|ga|gan)|sonar|suenan?|suene|sono|sonaron|sonado|cae|caen|cayo|caido|entran?|entro|entrado|pitan?|pitado|aparecen?|aparecido|reciben?|recibo|recibido|recib[ií]|reflejan?)';
const CARRERA =
  '(?:carreras?|carreritas?|viajes?|pedidos?|servicios?|solicitud(?:es)?|ofertas?|clientes?|notificacion(?:es)?|nad+a+|nadita|ningun[oa]?|ni una?)';

/** Lo que no llega es otra cosa: un código, un correo, dinero, un regalo, el uniforme. */
const NO_ES_CARRERA =
  /\b(codigo|sms|mensaje|correo|enlace|dinero|plata|pago|recarga|regalo|bono|saldo|retiro|uniforme|camisa|bolso|casco|calcomania|comida|mapa|actualizacion|opcion|terminar|finalizar|code|email|money|payment|refund|payout|gift)\b/;

const SIN_CARRERAS: readonly RegExp[] = [
  new RegExp(`\\bno\\b.{0,22}\\b${LLEGA}\\b.{0,45}\\b${CARRERA}\\b`),
  new RegExp(`\\b${CARRERA}\\b.{0,25}\\bno\\b.{0,12}\\b${LLEGA}\\b`),
  new RegExp(`\\bconect(?:ado|ada|o|e|arme|andome)\\b.{0,90}\\bno\\b.{0,25}\\b${LLEGA}\\b`),
  new RegExp(`\\bno\\b.{0,20}\\b${LLEGA}\\b.{0,60}\\bconectad[oa]\\b`),
  /\bsuena\b.{0,45}\bno\b.{0,25}\b(veo|refleja|aparece|sale)\b/,
  /\bsin (ningun |ninguna |una |un )?(carreras?|viajes?|pedidos?|servicios?)\b.{0,30}\b(conectad[oa]|dias|horas|todavia|aun)\b/,
  /\bconectad[oa]\b.{0,45}\bsin (ningun |ninguna |una |un )?(carreras?|viajes?|pedidos?|servicios?)\b/,
  new RegExp(
    `\\b(?:como (?:hago|ago)|que hago|falta es)\\b.{0,25}\\b(?:lleguen|llegar|salgan|caigan)\\b.{0,20}\\b${CARRERA}\\b`,
  ),
  /\b(not|n t|no|never|any)\b.{0,30}\b(get|getting|got|receive|receiving|received)\b.{0,25}\b(rides?|trips?|orders?|offers?|requests?)\b/,
  /\bno (rides?|trips?|orders?|offers?|requests?)\b/,
];
const NO_CONECTA: readonly RegExp[] = [
  /\bno\b.{0,25}\b(deja|puedo|permite|sale|logro|podido|abre)\b.{0,22}\bconect(ar|arme|arse|o)\b/,
  /\bconectar(me|se)?\b.{0,30}\bno (me )?(lo )?(deja|permite|sale|funciona)\b/,
  /\bno (se |me )conecta\b/,
  /\b(can t|cannot|won t|unable to)\b.{0,20}\b(go online|connect)\b/,
];
/** Pide que NO le lleguen avisos. */
const NO_QUIERE_AVISOS = /\bno (me )?lleguen\b.{0,20}\bnotificacion(es)?\b/;
/** No se conecta porque anda en otra cosa: no es un problema que revisar. */
const ANDA_EN_OTRA =
  /\b(de viaje|otro trabajo|familiar(es)?|enferm\w*|taller|manana (me |si |activo)|mas tarde|cuando (llegue|este en)|se me (dano|echo a perder))\b/;
const UBICACION: readonly RegExp[] = [
  /\b(ajust\w+|registr\w+|activ\w+|arregl\w+|actualiz\w+)\b.{0,25}\b(ubicacion|gps)\b/,
  /\b(ubicacion|gps)\b.{0,35}\b(no|vieja|desactualizada|ajust\w+|error|falla)\b/,
  /\b(location|gps)\b.{0,30}\b(not|n t|old|error|adjust|update)\b/,
];

export type PideCarreras = 'sin_carreras' | 'no_conecta' | 'ubicacion';

/** Un conductor que dice que no le llegan carreras, que no lo deja conectarse o que falla su ubicación. */
export function hablaDeCarreras(texto: string): PideCarreras | null {
  const t = normalizar(texto);
  if (t.length > 400 || NO_ES_CARRERA.test(t) || NO_QUIERE_AVISOS.test(t)) return null;
  if (UBICACION.some((r) => r.test(t))) return 'ubicacion';
  if (ANDA_EN_OTRA.test(t)) return null;
  if (NO_CONECTA.some((r) => r.test(t))) return 'no_conecta';
  return SIN_CARRERAS.some((r) => r.test(t)) ? 'sin_carreras' : null;
}

export type PideViaje =
  | 'no_llega'
  | 'cancelado'
  | 'demora'
  | 'no_lo_pidio'
  | 'si_se_hizo'
  | 'codigo'
  | 'como_cancelo'
  | 'vuelto'
  | 'perdido';

const QUIEN = '(?:conductora?|chofer|motorizado|moto|carro|taxi|repartidor|delivery|driver)';
const SUYO =
  '(?:paquetes?|encomienda|cosas|telefono|celular|bolsos?|cartera|billetera|maleta|mochila|llaves|lentes|documentos|cedula)';
const VIAJE: readonly (readonly [PideViaje, readonly RegExp[]])[] = [
  [
    'vuelto',
    [
      /\b(no|sin)\b.{0,18}\b(dio|dieron|devolvio|entrego|dar|darme|tenia|quiso)\b.{0,18}\b(vuelto|sencillo)\b/,
      // «Cambio» a secas también es otra cosa («opción de cambio de dirección»): tiene que ser lo que no le dieron.
      /\bno\b.{0,18}\b(dio|dieron|devolvio|entrego|dar|darme|tenia)\b (el |mi |su )?cambio\b(?! de)/,
      /\bse (fue|quedo|llevo|va|queda|lleva)\b.{0,12}\b(mi|el|con el|con mi) (vuelto|cambio|dinero|plata)\b/,
      /\b(did not|didn t|never)\b.{0,8}\b(give|gave|get|got|return)\b.{0,14}\bchange\b/,
    ],
  ],
  [
    'perdido',
    [
      new RegExp(
        `\\bse (?:(?:fue|quedo) con|llevo|robo)\\b.{0,12}\\b(?:mi|mis|el|la|los|las|un|una) ${SUYO}\\b`,
      ),
      // En presente solo si es suyo y se queda con él: «¿la moto se lleva un paquete?» pregunta por los envíos.
      new RegExp(`\\bse queda con (?:mi|mis) ${SUYO}\\b`),
      new RegExp(
        `\\b(?:deje|olvide|perdi|se me (?:quedo|quedaron|olvido))\\b.{0,25}\\b${SUYO}\\b.{0,20}\\b(?:en|dentro|durante|con)\\b.{0,12}\\b(?:carro|moto|taxi|viaje|carrera|vehiculo|conductor|chofer|asiento)\\b`,
      ),
      /\b(left|lost|forgot) my\b.{0,40}\b(car|ride|taxi|driver|moto)\b|\b(took|left with|stole) my (phone|bag|wallet|package|things|stuff|keys)\b/,
    ],
  ],
  [
    'si_se_hizo',
    [
      /\b(viaje|carrera|servicio|traslado)\b.{0,25}\bsi (se )?(hizo|dio|realizo)\b/,
      /\b(viaje|carrera|servicio|traslado) (ya )?se (hizo|realizo|completo)\b/,
      /\b(pague|le di|cancele)\b.{0,30}\b(efectivo|al conductor|al chofer)\b/,
      /\bno (estaba|estuve) en (el|ese) (sitio|punto|lugar)\b/,
      /\b(ride|trip) (did|was) (happen|completed|done)\b|\bi paid (the driver|cash|in cash)\b/,
    ],
  ],
  [
    'no_lo_pidio',
    [
      /\bno (yo )?(he )?(solicite|solicitado|pedi|pedido|hice|he hecho)\b.{0,25}\b(es[eao]s?|est[eao]s?|ningun[oa]?|nada|viaje|carrera|traslado|servicio)\b/,
      /\b(i )?(did not|didn t|never) (request|order|ask for|book)\b/,
    ],
  ],
  [
    'codigo',
    [
      /\bcodigo\b.{0,25}\b(viaje|carrera|conductor|chofer|4 digitos|cuatro digitos|iniciar|empezar)\b/,
      /\b(conductor|chofer)\b.{0,30}\b(pide|pidio|pidiendo)\b.{0,20}\b(codigo|pin)\b/,
      /\b(4|four) digit (code|pin)\b|\bride code\b/,
    ],
  ],
  [
    'como_cancelo',
    [
      /\b(como|donde)\b.{0,25}\bcancel(o|ar|arlo|arla)\b/,
      /^(quiero |necesito )?cancelar( (el|mi|un) (viaje|pedido|servicio))?$/,
      /\bhow (do|can) i cancel\b/,
    ],
  ],
  [
    'cancelado',
    [
      new RegExp(
        `\\b${QUIEN}\\b.{0,45}\\b(?:cancel\\w+|rechaz\\w+|solto|libero|se fue(?! (?:al|para el|a su|a la casa))|me dejo (?:botad|tirad|plantad|varad|esperando|abandonad|sol[oa]|a mitad|a medio|lejos|en otr)\\w*)(?=$|\\s)`,
      ),
      /\bme (la |lo )?(rechaz|cancel)\w+\b/,
      /\b(rechaz(o|aron)|cancel(o|aron))\b.{0,40}\b(chofer|conductora?|viaje|carrera|pedido|servicio)\b/,
      /\bno (yo |la |lo |yo la |yo lo )?cancele\b/,
      /\bcancele\b.{0,60}\b(porque|por que|xq|pasaron|minutos|kilometros|lejos|demora|demoraba|demoro)\b/,
      /\b(driver|ride|trip|order)\b.{0,30}\bcancel(ed|led)?\b/,
    ],
  ],
  [
    'demora',
    [
      /\bdemor(a|o|aba|ando|aron|ado|ando)\b.{0,15}\bmuch[oa]\b/,
      /\b\d{1,3} (minutos|min|horas?)\b.{0,40}\b(esper\w+|no puedo)\b/,
      /\besperando\b.{0,40}\b(conductora?|chofer|moto|carro|viaje|carrera|pedido|\d{1,3} (minutos|min))\b/,
      /\bwaiting\b.{0,40}\b(driver|ride|order|\d+ min\w*)\b/,
    ],
  ],
  [
    'no_llega',
    [
      new RegExp(`\\bno\\b.{0,12}\\bllega(?:do)?\\b.{0,18}\\b(?:mi |el |la )?${QUIEN}\\b`),
      new RegExp(
        `\\b${QUIEN}\\b.{0,45}\\bno (?:me )?(?:lleg\\w+|ha llegado|viene|aparece|lo veo|la veo|se mueve)\\b`,
      ),
      /\b(pedi|solicite)\b.{0,70}\bno\b.{0,12}\b(llega|llego|llegado|vino|aparecio)\b/,
      /\bno (no )?(me )?(ha |a |ya )?llegado( todavia| aun)?$/,
      /\bno (me )?(ha|a) llegado( y)? no (lo|la) veo$/,
      /^(todavia |aun )?no (lo|la) veo( llegar| venir| en el mapa)?$/,
      /\bdonde (esta|viene|va)\b.{0,12}\b(mi |el |la )?(conductora?|chofer|moto|carro|pedido|viaje|repartidor)\b/,
      /\bmi (viaje|pedido|carrera) (no llega|donde esta|que paso)\b/,
      /\b(driver|ride|order)\b.{0,30}\b(not|n t|never)\b.{0,12}\b(here|arriv\w+|show\w*|come|coming)\b|\bwhere is my (driver|ride|order)\b/,
    ],
  ],
];

/** Lo que se le pregunta cuando en su cuenta no se ve nada. */
export const PIDE_EL_DIA = ['¿Qué día fue y a qué hora?', 'What day and time was it?'] as const;
export const PIDE_LA_CUENTA = [
  '¿Lo pediste desde otra cuenta o con otro número?',
  'Did you request it from another account or phone number?',
] as const;

const DE_SU_REGISTRO =
  /\bcodigo\b.{0,60}\b(sesion|cuenta|registr\w+|verific\w+|confirm\w+|sms|mensaje|whatsapp|correo)\b|\bcode\b.{0,60}\b(sign|log|account|verif\w+|confirm\w+|text|email)\b/;

/** Pregunta qué pasaría, no cuenta algo que pasó: la contesta su guía. */
const QUE_PASARIA =
  /\bque (pasa|pasaria|sucede) (si|cuando)\b|\bsi (yo )?(lo |la )?cancelo\b|\bpor cancelar\b|\bwhat (happens|if)\b|\bif (i|the driver|my driver) cancel/;
/** «¿Qué pasa si…?» siempre es una suposición, también con el vuelto. */
const SI_PASARA = /\bque (pasa|pasaria|sucede) si\b|\bwhat (happens )?if\b/;
/** Aunque lo pregunte, cuenta algo que le pasa a él. */
const LE_PASA = /\b(a cada rato|todo el tiempo|siempre|otra vez|every time|always)\b/;
/** Cuenta que todo salió bien. */
const CONFORME =
  /\b(todo (muy )?(bien|excelente|perfecto|chevere)|(excelente|muy buen|buen) (servicio|viaje|conductor)|great (ride|service)|all good)\b/;
const PERO =
  /\b(pero|no|nunca|solo que|aunque|excepto|menos|sin embargo|lo malo|falto|but|not|never|except)\b/;

const preguntaQuePasaria = (t: string) => QUE_PASARIA.test(t) && !LE_PASA.test(t);

/** Lo que el pasajero o el cliente cuenta de su último viaje o pedido. */
export function hablaDeSuViaje(texto: string): PideViaje | null {
  const t = normalizar(texto);
  if (t.length > 400) return null;
  // El vuelto y lo que se quedó con el conductor van primero: ni un «excelente servicio» ni un «¿qué hago
  // cuando…?» los tapan.
  for (const [cual, reglas] of SI_PASARA.test(t) ? [] : VIAJE)
    if ((cual === 'vuelto' || cual === 'perdido') && reglas.some((r) => r.test(t))) return cual;
  if (preguntaQuePasaria(t) || (CONFORME.test(t) && !PERO.test(t))) return null;
  // El código para entrar o confirmar el celular no es el del viaje (C-CODIGO-LLEGA).
  if (DE_SU_REGISTRO.test(t)) return null;
  for (const [cual, reglas] of VIAJE) if (reglas.some((r) => r.test(t))) return cual;
  return null;
}

/** Lo que no puede iniciar o completar es otra cosa: su sesión, su registro, sus papeles. */
const NO_ES_UN_VIAJE =
  /\b(sesion|registro|perfil|cuenta|verificacion|formulario|solicitud|documentos?|papeles|fotos?|licencia)\b/;

/** El conductor cuenta que perdió, soltó o no pudo cerrar un viaje suyo. */
export function hablaDeUnViajeSuyo(texto: string): boolean {
  const t = normalizar(texto);
  if (preguntaQuePasaria(t)) return false;
  return (
    /\b(quitaron|cancelaron|cancelo)\b.{0,33}\b(carrera|viaje|servicio|cliente|pasajer[oa])\b/.test(
      t,
    ) ||
    /\b(cliente|pasajer[oa])\b.{0,30}\b(cancelo|no (estaba|aparecio|salio|llego))\b/.test(t) ||
    (!NO_ES_UN_VIAJE.test(t) &&
      /\bno (me )?(sale|deja|puedo|aparece)\b.{0,25}\b(terminar|finalizar|iniciar|completar)\b/.test(
        t,
      )) ||
    /\b(tuve|hubo) (un |unos )?(problemas?|inconvenientes?)\b.{0,20}\b(carrera|viaje|servicio)\b/.test(
      t,
    )
  );
}

const QUE_DINERO =
  '(?:recargas?|saldo|regalo|bono|retiro|pago|dinero|plata|deposito|transferencia|devolucion|comision|dolar(?:es)?)';
const DINERO: readonly RegExp[] = [
  new RegExp(
    `\\bno\\b.{0,18}\\b(?:lleg\\w+|aparec\\w+|reflej\\w+|acredit\\w+|cay\\w+|entr\\w+|carg\\w+|ve|veo)\\b.{0,22}\\b${QUE_DINERO}\\b`,
  ),
  new RegExp(
    `\\b(?:mi|el|la|mis) ${QUE_DINERO}\\b.{0,30}\\bno\\b.{0,15}\\b(?:lleg\\w+|aparec\\w+|reflej\\w+|esta|cay\\w+|sale)\\b`,
  ),
  /\bme (han |an )?(descont|rebaj|cobr|debit|rest)\w+\b.{0,70}\b(saldo|comision|carreras?|viajes?|bs|bolivares|dolar(es)?|plata|dinero|sin|nunca|no)\b/,
  new RegExp(
    `\\b(?:sigo sin|sin poder|aun sin|todavia sin) (?:ver|recibir)\\b.{0,12}\\b${QUE_DINERO}\\b`,
  ),
  // «Me quitaron la carrera» es de su viaje; «me quitaron saldo», de su dinero.
  /\bme (han |an )?quit\w+\b.{0,70}\b(saldo|comision|bs|bolivares|dolar(es)?|plata|dinero)\b/,
  /\b(se me |me )(bajo|desaparecio|perdio)\b.{0,15}\b(el |mi )?(saldo|dinero|plata|regalo|bono)\b/,
  /\b(donde esta|que paso con|cuando (me )?(llega|pagan|cae|entra))\b.{0,20}\b(mi |el |la )?(recarga|saldo|regalo|bono|retiro|pago|dinero|plata)\b/,
  /\bcuando\b.{0,20}\b(depositan|pagan|transfieren|sale|mandan)\b.{0,12}\b(mi|el) (retiro|pago|dinero|plata)\b/,
  /\bmi (recarga|retiro)\b.{0,25}\b(pendiente|revision|rechaz\w+|aprob\w+|demor\w+)\b/,
  /\b(where is|when will i get|did not get|didn t get|haven t received|not received)\b.{0,20}\b(my )?(payout|withdrawal|top up|balance|gift|money|refund)\b/,
];

/** Dinero que no ve o que le descontaron. Todo reclamo de C-CAMILA-DINERO-AL-EQUIPO también cuenta. */
export function hablaDeSuDinero(texto: string): boolean {
  const t = normalizar(texto);
  return t.length <= 600 && (esCasoDeDinero(texto) || DINERO.some((r) => r.test(t)));
}

/** El conductor avisa que algo del pasajero quedó en su vehículo. */
export function algoDelPasajero(texto: string): boolean {
  const t = normalizar(texto);
  // «Olvidó su cartera y no me pagó» es de dinero.
  if (/\b(pag(o|ar|aron|ue)|cobr\w+|debe|paid|pay)\b/.test(t)) return false;
  return (
    (/\b(olvido|olvidaron|forgot)\b/.test(t) ||
      /\b(dejo|dejaron|quedo|quedaron|left)\b.{0,60}\b(en|dentro|in|on)\b.{0,12}\b(moto|carro|taxi|vehiculo|asiento|car|seat)\b/.test(
        t,
      )) &&
    /\b(cliente|pasajer[oa]|rider|passenger|customer)\b/.test(t) &&
    new RegExp(`\\b(?:${SUYO}|phone|bag|wallet|keys)\\b`).test(t)
  );
}

const PREGUNTA_COMO =
  /\b(que (hago|hacer) si|(?<!no )puedo|se puede|what (do|should) i do if|can i)\b/;
const OTRO_PAGO =
  /\b(bono|regalo|premio|invitar|referid\w+|recarga|retiro|bonus|gift|sino (con|por))\b/;
/** El conductor cuenta que el pasajero no le pagó. */
export function noLePagaron(texto: string): boolean {
  const t = normalizar(texto);
  return (
    !SI_PASARA.test(t) &&
    !PREGUNTA_COMO.test(t) &&
    !OTRO_PAGO.test(t) &&
    /\b(clientes?|pasajer[oa]s?|rider|passenger|customer)\b/.test(t) &&
    (/\bno (me |nos )?(ha |a |han |habia )?(pago(?! movil)|pagado|pagaron|transfirio|transferido)\b/.test(
      t,
    ) ||
      /\bno (me |nos )(paga|pagan|transfiere)\b|\bno (me |nos )?(quiso|quiere|quisieron) (pagar\w*|transferir\w*)\b/.test(
        t,
      ) ||
      /\bsin (pagar|pagarme)\b|\b(didn t|did not|refused to|never|hasn t|has not) (pay|paid)\b/.test(
        t,
      ))
  );
}

/**
 * Una respuesta al dato es SOLO el dato. Se mira palabra por palabra: con una sola que no sea de fecha,
 * hora o cuenta («borrar», «recargar», «gracias», «quiero») ya es otra cosa y se contesta como siempre.
 */
const DE_RELLENO =
  /^(a|al|e|de|del|el|la|las|lo|los|en|y|o|fue|era|eran|es|eso|como|creo|que|mas|menos|tipo|por|un|una|m|am|pm|p|it|was|on|at|the|in|around|about|i|think|est[ea]|mism[oa]|this|same)$/;
const DE_FECHA =
  /^(ayer|anoche|antier|anteayer|hoy|ahorita|rato|lunes|martes|miercoles|jueves|viernes|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|tarde|noche|madrugada|mediodia|medianoche|semana|dias?|horas?|\d{1,4}|\d{1,2}(am|pm)|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|yesterday|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|night|noon|days?|hours?)$/;
const CON_LA_FECHA = /^(pasad[oa]|media|cuarto|hace|manana|minutos|last|ago)$/;
const DE_CUENTA =
  /^(otr[oa]s?|cuentas?|numeros?|telefono|celular|correo|whatsapp|espos[oa]|mama|papa|hij[oa]|herman[oa]|novi[oa]|amig[oa]|\d{5,15}|another|other|account|number|phone|email|wife|husband|friend)$/;
const CON_LA_CUENTA = /^(si|no|con|desde|mi|yes|yeah|from|with|my)$/;

/** Lo que contesta a «¿qué día fue?» o «¿desde otra cuenta?», cuando no se vio nada en la suya. */
export function contestaElDato(pregunta: string, texto: string): boolean {
  if (texto.includes('?')) return false;
  const palabras = normalizar(texto.replace(/\S+@\S+/g, ' correo '))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ');
  if (palabras.length > 16) return false;
  const solo = (...reglas: RegExp[]) =>
    palabras.every((p) => [DE_RELLENO, ...reglas].some((r) => r.test(p)));
  const nombra = (r: RegExp) => palabras.some((p) => r.test(p));
  // «Mañana» a secas es el día que viene; «esta mañana» o «en la mañana» ya pasó. «A la una» es una hora.
  const frase = palabras.join(' ');
  const conFecha = nombra(DE_FECHA) || /\b(la|esta) manana\b|\ba la una\b/.test(frase);
  if (PIDE_EL_DIA.some((p) => pregunta.includes(p)))
    return solo(DE_FECHA, CON_LA_FECHA) && conFecha;
  if (PIDE_LA_CUENTA.some((p) => pregunta.includes(p)))
    return (
      solo(DE_FECHA, CON_LA_FECHA, DE_CUENTA, CON_LA_CUENTA) && (conFecha || nombra(DE_CUENTA))
    );
  return false;
}
