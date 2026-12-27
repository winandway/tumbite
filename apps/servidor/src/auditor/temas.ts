/**
 * C-CAMILA-AUDITOR: de qué habla la persona y si dice que ya quedó o que sigue igual. Son palabras,
 * no un modelo: el acierto todavía no se midió a mano, y la pantalla lo dice. Salen de la medición
 * del 26 dic 2026. El orden manda: lo más específico va primero y es el tema principal.
 */
const TEMAS: readonly (readonly [string, readonly RegExp[]])[] = [
  [
    'pasajero_viaje_en_curso',
    [
      /no (ha |a )?llegado|no lo veo|cancel/,
      /estoy (aqui )?(afuera|frente)/,
      /(necesito|quiero) (un |una )?(auto|carro|taxi|moto\b)/,
      /necesito ir|que me busquen|mi conductor|como (pido|pedir)/,
      /pedir (un |una )?(taxi|carro|viaje|moto)|order a/,
    ],
  ],
  [
    'saldo_recarga',
    [
      /recarg|saldo|pago movil|pague|deposit|transferi|billetera|comision|me descont/,
      /cobr(o|a|aron|e)\b|reembols/,
      /\brecharge|\btop.?up/,
    ],
  ],
  [
    'dinero_ganancias',
    [
      /retir|ganancia|me deben|bono|regalo|promo|cupon|descuento/,
      /no me (han )?pagad/,
      // Lo que le prometieron por empezar: «el monto prometido por ser la primera vez».
      /\b(monto|dinero|plata|premio|incentivo|pago)\b.{0,40}\b(promet|prometi|ofrec|primera vez|primer viaje|primera carrera)/,
      /\b(promet|ofrec)\w*.{0,30}\b(monto|dinero|plata|premio|incentivo|pago|dolares|bolivares)\b/,
      /\b(promised|first.?time) (amount|money|payment|reward)\b/,
    ],
  ],
  [
    'acceso_codigo',
    [
      /codigo|contrasen|clave|iniciar sesion|sms/,
      /no (puedo|me deja) (entrar|ingresar|iniciar)/,
      /verificaci(on)? (de|del) (numero|celular|telefono)/,
      /recuperar (mi )?cuenta|abrir (mi )?cuenta|correo de (confirm|verific)/,
    ],
  ],
  [
    'documentos_aprobacion',
    [
      /document|licencia|cedula|certificado|antecedente|\brif\b|carnet|aprob|verific|rechaz/,
      /foto|placa|seguro|en revision|\blicen[sc]e\b/,
      /activ(ar|en|acion) (mi )?(cuenta|perfil)/,
    ],
  ],
  [
    'conectarse',
    [/conect|en linea|\bgps\b|ubicacion|permiso/, /\bconnect|\b(go|get|going) online\b/],
  ],
  [
    'carreras_viajes',
    [
      /carrera|viaje|servicio|pasajero|pedido|solicitud|cayendo|recoger|destino|tarifa|precio/,
      // «No me cae la recarga» y «no me llega el código» no hablan de carreras.
      /no me (cae|llega|sale|entran)(?!.{0,20}(recarg|saldo|pago|bono|codigo|correo|sms))|cuanto (cuesta|sale|vale|cobr)/,
      /\b(ride|trip|fare)s?\b/,
    ],
  ],
  ['uniforme_material', [/uniforme|sudadera|camisa|bolso|casco|identifique|calcomania|sticker/]],
  ['redes_referidos', [/redes sociales|youtube|instagram|tiktok|referir|recomiendo|invitar/]],
  [
    'actualizar_instalar',
    [/actualiz|instal|descarg|play ?store|apple|iphone|app ?store|enlace|link|version/],
  ],
  [
    'fallo_app',
    [
      /error|falla|pantalla|no puedo|no me deja/,
      /no (me )?(carga|abre|funciona|sirve|aparece)/,
      /se (cierra|queda|traba|congela)/,
    ],
  ],
  [
    'registro_ser_conductor',
    [
      /registr|inscrib|afili|requisito|trabajo|empleo|vacante|mototaxi|vehiculo|trabaja|laborar/,
      /ser (conductor|chofer|repartidor|mototaxi|parte)|mi (moto|carro|vehiculo)/,
      /quiero (trabajar|unirme|formar|ingresar)|empezar|activ(o|a|ar|e|ado)\b/,
      /conductor|chofer|repartidor|delivery|mensajero|tengo (una )?(moto|carro|auto)/,
    ],
  ],
  ['gerente_equipo_linea', [/gerente|lider|equipo|linea|grupo|franquicia|flota|oficina|encargado/]],
  ['comercio', [/restaurant|comercio|negocio|local|menu|producto|vender|tienda/]],
  ['envios_flex', [/envio|enviar|paquete|encomienda|flex|mudanza|camion/]],
  [
    'cobertura_zona',
    [/ciudad|zona|disponible en|llegan? a|funciona en|municipio|estan en/, /en que (parte|estado)/],
  ],
  [
    'como_funciona_info',
    [
      /como (funciona|hago|puedo|es)|informacion|info\b|que es|quienes son|donde/,
      /de que (se )?trata/,
    ],
  ],
  [
    'pide_persona',
    [/persona|asesor|humano|llam(ar|ada|en)|numero de|comunicar|atencion|whatsapp|ayud/],
  ],
  [
    'baja_privacidad',
    [/eliminar|borrar|dar de baja|no me (escriban|manden)/, /cancelar (mi )?cuenta/],
  ],
];
const NOMBRES = new Set(TEMAS.map(([n]) => n));
/** Todos los temas, por su nombre. */
export const LOS_TEMAS: readonly string[] = [...NOMBRES];
/** Un tema de verdad (no «saludo», «dato suelto» o «sin clasificar»): solo estos pueden reabrirse. */
export const esTema = (t: string) => NOMBRES.has(t);

/**
 * Un mensaje de pura cortesía: cada palabra está en esta lista cerrada, o son solo emojis. «Sí», «no» y «ya» no
 * están: contestan algo. Un audio, un mensaje vacío o una pregunta tampoco lo son.
 */
const DE_CORTESIA = new Set(
  (
    'hola buen buenas buenos dia dias tarde tardes noche noches feliz saludo saludos gracias mil muchas ' +
    'muchisimas infinitas por todo su tu la atencion ayuda muy amable amables ok okay okey oki vale listo ' +
    'perfecto excelente genial super dale claro entendido de acuerdo igualmente bendiciones camila amigo amiga ' +
    'hi hello hey good morning afternoon evening night thanks thank you so much very great perfect welcome bye'
  ).split(' '),
);
/** Como las anota el servidor: «Reacción · 👍» y «Quitó una reacción». */
const DE_REACCION =
  /^(reaccion|reaction) · [^\p{L}\p{N}]+$|^(quito una reaccion|removed a reaction)$/u;
export function esCortesia(texto: string): boolean {
  if (/[?¿]/.test(texto) || texto.startsWith('(')) return false;
  const x = normal(texto);
  if (DE_REACCION.test(x)) return true;
  const palabras = x.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!palabras.length) return /\p{Extended_Pictographic}/u.test(texto);
  // «Ayuda» sola la pide; «gracias por tu ayuda» la agradece.
  if (palabras.includes('ayuda') && !palabras.includes('gracias')) return false;
  return palabras.every((p) => DE_CORTESIA.has(p));
}

/** Las palabras de un saludo o de un acuse. Un mensaje hecho solo de ellas no trae tema. */
const DE_SALUDO = new Set(
  (
    'hola holaa buen buenas buenos bueno dia dias tarde tardes noche noches que tal como esta estan ' +
    'saludo saludos gracias mil muchas muy amable ok okay okey vale listo perfecto excelente si no ' +
    'bien dale claro entendido de acuerdo igualmente bendiciones feliz senorita sr sra camila amigo ' +
    'amiga hi hello thanks thank you ya esto eso a la el y yo'
  ).split(' '),
);

/** Reacciones, contestadores de otros negocios y publicidad. */
const RUIDO: readonly RegExp[] = [
  /^reaccion\b|gracias por tu mensaje|no podemos responder|no disponible|https?:\/\//,
  /your (business|page)|reacciono a traves|\brifa|este es un msj/,
];

/** Minúsculas, sin acentos y con un solo espacio. */
export const normal = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();

const alguno = (x: string, patrones: readonly RegExp[]) => patrones.some((p) => p.test(x));
const esRuido = (x: string) => alguno(x, RUIDO);
const esSaludo = (texto: string) =>
  normal(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .every((p) => DE_SALUDO.has(p));

const DE_REGISTRO = new Set([
  'formulario',
  'verificar_whatsapp',
  'documentos_listos',
  'dato_suelto',
]);

/**
 * Los temas de un asunto, el principal primero. `textos`: lo que escribió la persona («(audio)» y
 * parecidos no cuentan). `marcas`: qué hizo Camila. `avisoPrevio`: le había llegado un aviso solo.
 */
export function temasDe(
  textos: readonly string[],
  marcas: readonly string[] = [],
  avisoPrevio = false,
): string[] {
  let limpios = textos.filter((x) => !x.startsWith('(')).map(normal);
  if (limpios.length) {
    const utiles = limpios.filter((x) => !esRuido(x) && !esSaludo(x));
    if (!utiles.length && limpios.some(esRuido)) return ['ruido'];
    if (utiles.length) limpios = utiles;
  }
  const junto = limpios.join(' ');
  const hallados = junto ? TEMAS.filter(([, p]) => alguno(junto, p)).map(([n]) => n) : [];
  if (hallados.length) return hallados;
  if (marcas.some((m) => m.startsWith('registro') || DE_REGISTRO.has(m))) return ['flujo_registro'];
  if (avisoPrevio) return ['respuesta_a_aviso'];
  if (!limpios.length) return ['audio_o_foto'];
  if (limpios.every((x) => esSaludo(x) || x.length <= 3 || !/[a-z]/.test(x))) return ['saludo'];
  if (limpios.every((x) => x.includes('@') && !x.includes(' '))) return ['dato_suelto'];
  return ['sin_clasificar'];
}

/**
 * Las frases de «ya quedó», enteras. Por sí solas nunca confirman: dejan el asunto en «Parcialmente
 * resuelto», porque lo dijo la persona y no consta en su cuenta.
 */
const YA_QUEDO = new Set([
  'ya funciono',
  'ya me funciona',
  'ya me funciono',
  'ya pude',
  'ya pude entrar',
  'ya pude conectarme',
  'ya me pude conectar',
  'ya puedo entrar',
  'ya puedo conectarme',
  'ya me puedo conectar',
  'ya me conecte',
  'ya entre',
  'ya logre entrar',
  'ya logre conectarme',
  'ya lo logre',
  'ya lo resolvi',
  'ya lo solucione',
  'ya quedo',
  'ya quedo resuelto',
  'ya quedo solucionado',
  'ya esta resuelto',
  'ya esta solucionado',
  'ya se resolvio',
  'ya se soluciono',
  'quedo resuelto',
  'quedo solucionado',
  'problema resuelto',
  'problema solucionado',
  'todo resuelto',
  'it works now',
  'it is working now',
  'it worked',
  'it is fixed',
  'it is fixed now',
  'it is solved',
  'it is resolved',
  'i got it working',
  'i am in now',
  'i can log in now',
  'i can go online now',
  'problem solved',
]);
/** Lo que puede acompañar a la frase sin cambiarla. Sin «no», sin «si» y sin nada que ponga condición. */
const CORTESIA = new Set(
  (
    'hola buenas buenos dias tardes noches listo perfecto excelente gracias muchas mil muy amable ok ' +
    'okay bien camila amigo amiga bendiciones hi hello great perfect thanks thank you so much'
  ).split(' '),
);
const sinCortesia = (texto: string) => {
  const palabras = normal(texto)
    .replace(/\bit['’]?s\b/g, 'it is')
    .replace(/\bi['’]?m\b/g, 'i am')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const cortes = (p: string | undefined) => p !== undefined && CORTESIA.has(p);
  while (cortes(palabras.at(0))) palabras.shift();
  while (cortes(palabras.at(-1))) palabras.pop();
  return palabras.join(' ');
};

/** Una frase que solo supone: «si no me aprueban…». */
const SUPONE = /\b(si (aun |todavia |yo )?(no|me|mi)|if (i|my|it|the|they))\b.*/;
/** Lo que saca por su cuenta de lo que le dijeron: «entonces mi vehículo aún no…». */
const DEDUCE = /\b(entonces|o sea|osea|asi que|es decir|por lo tanto)\b.*/;
/**
 * Lo que la persona afirma, sin sus preguntas, sus suposiciones ni sus deducciones: nada de eso es una queja.
 * Con `porQue`, «¿por qué no me aprueban la licencia?» se queda: da el problema por hecho.
 */
function loQueAfirma(texto: string, porQue = false): string {
  return (texto.match(/[^.!;\n?]+\??/g) ?? [])
    .flatMap((frase) => {
      const abre = frase.indexOf('¿');
      const pregunta = abre >= 0 || frase.endsWith('?');
      if (!pregunta) return [normal(frase)];
      const dicho = normal(frase.slice(0, Math.max(abre, 0)));
      const dentro = normal(frase.slice(abre + 1)).replace(/\?$/, '');
      return porQue && /^(y |pero |and |but )?(por ?que|why)\b/.test(dentro)
        ? [dicho, dentro]
        : [dicho];
    })
    .map((x) => x.replace(DEDUCE, '').replace(SUPONE, '').trim())
    .filter(Boolean)
    .join('. ');
}

/**
 * Los problemas que una frase puede nombrar. Es una lista cerrada: «no», «aún» o «todavía» sueltos no nombran
 * ninguno, y lo que no está aquí no es una queja.
 */
const NO_CONECTA: readonly RegExp[] = [
  /\b(no|sin|nunca) (me |se |nos )?(puedo |puede |pude |podido |logro |logre |deja |dejo |dejan |permite |permitio |quiere |poder |he podido |ha dejado )?(volver a )?(conect|poner(me|se)? en linea|estar en linea|entrar en linea)/,
  /\b(can ?not|can['’]?t|could ?n['’]?t|could not|unable to|let me|lets me) (connect|go online|get online)\b/,
];
/**
 * Lo único que vale como reclamo de saldo: dice que una recarga (o un pago hecho para recargar) no llegó, no
 * aparece, no se la aprueban o sigue pendiente.
 */
const NO_LLEGO: readonly RegExp[] = [
  /\b(no|nunca) (me |se )?(ha |han |he )?(cae|cayo|caido|llega|llego|llegado|aparece|aparecio|aparecido|refleja|reflejo|reflejado|acredita|acreditan|acredito|acreditaron|acreditado|aprueban|aprobaron|aprobado|veo|visto) (la |mi |el |una |esa |esta )?(recarga|pago movil|transferencia|deposito)\b/,
  // «Hice la recarga y no me aparece». Si después nombra otra cosa, habla de esa otra cosa.
  /\b(recarga|pago movil|transferencia|deposito)( que hice| de hoy| de ayer| para el saldo| para recargar)?( ayer| hoy)?,?( y| pero)?( aun| todavia)? no (me |se )?(la )?(ha |han )?(cae|cayo|llega|llego|llegado|aparece|aparecio|aparecido|refleja|reflejo|reflejado|acredita|acreditan|acreditaron|acreditado|aprueban|aprobaron|aprobado)\b(?! (el|la|los|las|un|una|mi|mis|tu|su) )/,
  /\b(recarga|pago movil|transferencia|deposito)( que hice| de hoy| de ayer| para el saldo| para recargar)?( ayer| hoy)?,?( y| pero)?( aun| todavia)? (sigue|esta) (pendiente|en revision|en espera|sin aprobar)\b/,
  /\b(recharge|top.?up)( i made)?,?( and| but)?( it)? (has|have|did|is|was)( not|n.?t) (yet )?(been )?(arrived?|appear|appeared|show|shown|showing|approved|credited|reflected)\b/,
  /\b(can not|cannot|can.?t|do not|don.?t) see (my|the) (recharge|top.?up)\b/,
  /\b(recharge|top.?up)( is)?( still)? (pending|in review|under review)\b/,
];
const NO_APRUEBAN: readonly RegExp[] = [
  /\b(no|nunca|sin) (me |se |nos )?(lo |la |los |las )?(han |ha |he sido |fue |esta |estan )?(sido |hayan )?(aprob|aprueb|verific|revis|acept|activ)/,
  /\b(me |se |fue |esta |estan |lo |la |los |las )(han |ha |sido )?(rechaz|neg(aron|ado)\b|deneg)/,
  /\brechaz(aron|ado|ada|ados|adas)\b/,
  /\b(sigue|siguen|sigo|esta|estan|aparece|aparecen|sale|salen|continua)( todavia| aun)? (en revision|pendientes?|en espera|sin (aprobar|revisar|verificar)|por aprobar)\b/,
  /\bespera(ndo|r|mos)? (por )?(la |mi |que |a que )?(me |lo |la )?(aprob|aprueb|verific|revis|respuesta de)/,
  /\b(not|never|n['’]?t) (been |yet |yet been )?(approved|verified|reviewed|accepted)\b/,
  /\b(was|were|got|is|been|you) (rejected|denied)\b|\b(still|is|are) (pending|in review|under review)\b/,
];
const DINERO_QUE_NO_LLEGO: readonly RegExp[] = [
  /\b(no|nunca) (me |nos )?(han |ha |he )?(pag|recib|lleg|cae|cayo|caido|dan\b|dieron|dado|deposit|acredit|aparec).{0,25}\b(monto|dinero|plata|bono|ganancias?|premio|incentivo|regalo|promocion|dolares|bolivares|retiro|prometi|ofrecid)/,
  /\bme (siguen debiendo|deben)\b/,
  /\b(did ?n['’]?t|have ?n['’]?t|never|not) (get|got|receive|received|been paid)\b.{0,25}\b(money|bonus|amount|payout|earnings|payment)\b/,
];
const SIN_CARRERAS: readonly RegExp[] = [
  /\bno (me |nos )?(han |ha )?(entr|ca[ei]|lleg|sal|aparec)\w* (ni )?(una |un |las |los |mas |nuevas |ningun |ninguna |nada de )?(sola |solo )?(carrera|viaje|servicio|pedido|oferta|solicitud)/,
  /\bno me (estan )?(entran|caen|cayendo|entrando)( ninguna| nada)?(?=$|[.,])/,
  /\b(mapa|gps|ubicacion)\b.{0,15}\bno (me |se )?(carga|abre|aparece|funciona|sale|sirve|ve)\b/,
  /\bno (me |se )?(carga|abre|aparece|sale|ve|veo) (bien )?(el |la )?(mapa|ubicacion)\b/,
  /\b(not|n['’]?t) (getting|get|receiving|receive) (any )?(rides?|trips?|orders?)\b/,
];
const FALLA_LA_APP: readonly RegExp[] = [
  /\bno (me )?(carga|abre|funciona|funciono|sirve|deja|dejan|permite)\b/,
  /\bno (lo |la )?(puedo|pude|logro|he podido) (volver a )?(entrar|ingresar|iniciar|subir|cargar|abrir|recargar|retirar|actualizar|instalar|descargar|registrar|ver|aceptar|pagar|enviar|verificar|cambiar|recuperar)/,
  /\bse (me )?(cierra|cae|cayo|cerro|traba|congela|queda (pegad|congelad|en blanco))/,
  /\b(da|dio|sale|salio|aparece|marca|tira) (un |el |siempre )*error\b/,
  /\b(does|did|do|is)(n['’]?t| not) (work|working|load|loading|open|opening|let)\b|\bnot working\b|\bcrash/,
];
const PROBLEMAS: readonly RegExp[] = [
  ...NO_CONECTA,
  ...NO_LLEGO,
  ...NO_APRUEBAN,
  ...DINERO_QUE_NO_LLEGO,
  ...SIN_CARRERAS,
  ...FALLA_LA_APP,
];
/** Nombra un problema suyo. Una pregunta, una suposición o un «no» suelto no lo son. */
export const esReclamo = (texto: string) => alguno(loQueAfirma(texto), PROBLEMAS);

/** Dice con todas sus letras que sigue igual. */
const SIGUE_IGUAL: readonly RegExp[] = [
  /\bsig(ue|uen|o) (igual|(con |en )?(el |lo )mismo|pasando)\b/,
  /\b(pasa|sale|hace|dice|aparece) lo mismo\b/,
  /\bstill the same/,
];
/** Probó y no pudo, o sigue sin lo que esperaba: dice algo si antes había preguntado o contado algo. */
const PROBO_Y_NO: readonly RegExp[] = [
  /\bsig(ue|uen|o) sin (que me )?(poder|funcion|conect|ca|lleg|aparec|aprob|revis|verific|abr|carg|serv|dej|entr|sal|resolv)/,
  /\bno (me )?funciono\b|\bno pude\b|\bno se (ha )?resol/,
  /\bno (esta |fue |quedo |ha sido )?(resuelto|solucionado)/,
  /\bnot fixed\b|didn.?t work/,
];
/** Nombra el problema: puede ser la primera vez que lo cuenta. */
const NO_ANDA: readonly RegExp[] = [
  /\bno (me )?funcion(?!aba)|\bno me deja(?!ba)/,
  /\bnada que (me )?(ca|lleg|aparec|funcion|aprueb|aprob|abr|carg|sirv|deja|entr|conect)/,
  /\bstill can( ?not|['’]?t)|\bnot working\b|doesn.?t work/,
];
/** Vuelve o continúa: con un problema nombrado al lado, es que sigue. */
const CONTINUA = /\b(aun|todavia|sigue|siguen|sigo|otra vez|de nuevo|tampoco|still|yet|again)\b/;
/** Un «no» corto: solo dice algo si contesta a la pregunta de si se resolvió. */
const NIEGA_CORTO = new Set(
  'no nop nope aun todavia nada tampoco not yet still negativo'.split(' '),
);
const soloNiega = (texto: string) =>
  sinCortesia(texto)
    .split(' ')
    .every((p) => NIEGA_CORTO.has(p));
/**
 * «Sigue igual», «no me funcionó», «todavía no me cae la recarga». `preguntaron`: lo último que le dijeron fue
 * preguntarle si se resolvió; solo entonces cuenta un «no», un «aún no» o un «todavía no» sueltos.
 */
export const diceQueSigue = (texto: string, preguntaron = false): boolean =>
  comoSigue(texto, preguntaron) !== null;

const EMPIEZA_NEGANDO = /^(no|nop|nope|aun|todavia|nada|tampoco|sigue|not|still)\b/;
/** Afirma que eso funcionó, aunque después nombre otra cosa: «sí funcionó, pero ahora no me deja…». */
const SI_FUNCIONO =
  /\b(si|ya) (me |se |lo )?(funciono|sirvio|pude|logre|resolvio|soluciono|quedo (listo|resuelto|bien))\b|\bit (worked|works now)\b/;
export const diceQueSiFunciono = (texto: string) => SI_FUNCIONO.test(normal(texto));

/** Lo dice, probó y no pudo, o nombra el problema: con lo último no se sabe si ya lo había contado. */
export function comoSigue(
  texto: string,
  preguntaron = false,
): 'lo_dice' | 'probo' | 'nombra' | null {
  const x = loQueAfirma(texto);
  if (alguno(x, SIGUE_IGUAL)) return 'lo_dice';
  if (preguntaron && !/[?¿]/.test(texto) && soloNiega(texto)) return 'lo_dice';
  const probo = alguno(x, PROBO_Y_NO);
  if (!probo && !alguno(x, NO_ANDA) && !(CONTINUA.test(x) && alguno(x, PROBLEMAS))) return null;
  // Le acaban de preguntar si se resolvió y empieza por el «no»: contesta a eso, no lo cuenta por primera vez.
  const contesta = preguntaron && !/[?¿]/.test(texto) && EMPIEZA_NEGANDO.test(sinCortesia(texto));
  if (contesta && !diceQueSiFunciono(texto)) return 'lo_dice';
  return probo ? 'probo' : 'nombra';
}

/**
 * Pregunta cómo se hace algo de la app, o dice que quiere hacerlo. Lista en positivo: tiene que nombrar una
 * acción de la app. «¿Me ayudan?», «quiero poner una queja» o «tengo un problema» no dicen todavía con qué.
 */
const ACCION =
  /\b(conect(ar|o)|recarg(ar|o)|sub(ir|o)\b|carg(ar|o)\b|cambi(ar|o)|registr(ar|o)|inscribir|entr(ar|o)\b|ingres(ar|o)|retir(ar|o)|actualiz(ar|o)|instal(ar|o)|descarg(ar|o)|verific(ar|o)|activ(ar|o)\b|ser conductor|connect|go online|recharge|top.?up|upload|change|register|sign.?up|log.?in|updat|install|withdraw)/;
const PREGUNTA =
  /[?¿]|(^|[.,;!] ?|\b(hola|buenas|dias|tardes|noches|saber|dime|explicame|know) )(y )?(como|donde|cuando|cuanto|por que|que (hago|necesito|debo|tengo que)|how|where|when|what do i)\b|\b(quiero|quisiera|necesito|deseo|i (want|need) to)\b/;
const ANUNCIA_PROBLEMA =
  /\b(problemas?|quejas?|reclamos?|fallas?|inconvenientes?|reportar|reporte|problems?|issues?|complaints?|report)\b/;
export const preguntaPorLaApp = (texto: string) => {
  const x = normal(texto);
  return PREGUNTA.test(x) && ACCION.test(x) && !ANUNCIA_PROBLEMA.test(x);
};

/** Las preguntas de Camila o del equipo que preguntan si se resolvió, enteras. Lista cerrada. */
const SI_SE_RESOLVIO: readonly RegExp[] = [
  /^(y )?(ya )?(te|le) (sirvio|funciono|funciona)( ya| ahora| la solucion| lo que te dije)?$/,
  /^(y )?(ya )?(funciona|funciono|sirvio|quedo|quedo resuelto|quedo listo|quedo solucionado|esta resuelto|se resolvio|se soluciono|se arreglo)( ya| ahora| el problema| tu problema)?$/,
  /^(y )?(ya )?(lo )?(pudiste|lograste|puedes)( ya)?( conectarte| entrar| ingresar| hacerlo| resolverlo| cargarlo| cargarla| subirlo| subirla| solucionarlo)?( ya| ahora)?$/,
  /^(did (this|that|it) (help|work)|is it (working|fixed|solved)( now)?|does it work( now)?|were you able to (connect|log in|go online|do it|fix it|upload it))$/,
];
export function preguntaSiSeResolvio(texto: string): boolean {
  const ultima = [...texto.matchAll(/([^.!?¿;:,\n]+)\?/g)].at(-1)?.[1];
  return ultima !== undefined && alguno(normal(ultima), SI_SE_RESOLVIO);
}

/**
 * De qué se queja y cómo dice que eso ya pudo. Solo vale la misma pareja: «no me deja cargar el pago» y «ya lo
 * cargué». El último grupo es la cosa que nombra, si nombra una: tiene que estar en la queja.
 */
const COSA = '(?: (?:el|la|los|las|mi|mis|un|una) ([a-z]+)(?: movil| de [a-z]+)?)?';
const YA_PUDO: readonly (readonly [RegExp, RegExp])[] = [
  [
    /conect|en linea|entrar|ingres|iniciar|connect|online|log ?in/,
    /^(ya )?(me )?(pude |puedo |logre |he podido )?(conectar(me)?|conecte|entrar|entre|ingresar|ingrese|iniciar sesion|estoy conectad[oa]|estoy en linea)$|^i (am in|can (log in|go online))( now)?$/,
  ],
  [
    /(deja|dejan|puedo|pude|podido|permite|logro)( volver a)? (carg|sub|envi|mand|adjunt|recarg|retir)|\b(upload|load|send)\b/,
    new RegExp(
      `^ya (?:me )?(?:lo |la |los |las )?(?:pude |puedo |logre |dejo )?(?:cargar(?:l[oa]s?)?|cargue|subir(?:l[oa]s?)?|subi|enviar(?:l[oa]s?)?|envie|mandar(?:l[oa]s?)?|mande|recargar|recargue|retirar(?:l[oa]s?)?|retire)${COSA}$|^i (?:already )?(?:uploaded|loaded|sent) it$|^it uploaded$`,
    ),
  ],
  [
    /\b(no|sin) .*(ca[ei]|lleg|aparec|reflej|acredit|entr|recib|pag|dado|dieron|deposit|sal[ei])|pendiente|deben|arrived|received/,
    new RegExp(
      `^ya (?:me |se )?(?:lo |la )?(?:cayo|cayeron|llego|llegaron|aparecio|aparecieron|reflejo|acreditaron|pagaron|depositaron|entro|entraron|salio|recibi)${COSA}$|^it (?:arrived|came through|showed up)$`,
    ),
  ],
  [
    /aprob|aprueb|revis|verific|rechaz|acept|approv|review/,
    new RegExp(
      `^ya (?:me )?(?:lo |la |los |las )?(?:aprobaron|verificaron|revisaron|aceptaron)${COSA}$|^ya (?:esta|quedo|salio) (?:aprobad|verificad)[oa]s?$|^it (?:was|is|got) approved(?: now)?$`,
    ),
  ],
  [
    /no (me |se )?(carga|abre|funcion|sirve|ve\b)|se (me )?(cierra|ca|traba|congela|queda)|working|load|open/,
    new RegExp(
      `^ya (?:me (?:carga|abre|aparece|sirve)|(?:me )?(?:cargo|abrio|sirvio))${COSA}$|^it (?:loads|opens) now$`,
    ),
  ],
];
const familias = (queja: string) => YA_PUDO.filter(([mal]) => mal.test(normal(queja)));
/** ¿La queja nombra algo que después se pueda reconocer como hecho? */
export const nombraAlgo = (queja: string) => familias(queja).length > 0;
/** Contesta que sí a si se resolvió. */
const AFIRMA_CORTO =
  /^((si|ya|yes|yeah|yep|it) )*(si|ya|yes|yeah|yep|(ya )?(me )?(funciona|funciono|sirvio|pude|quedo)|worked|works|did)( ya| now)?$/;

/**
 * Dice que ya quedó, por lo que contesta o por lo que nombra. `queja`: la última en que nombró un problema. Con
 * una pregunta, una negación o un «pero» en el mensaje, no.
 */
export function diceQueYaPudo(
  texto: string,
  { preguntaron, queja }: { preguntaron: boolean; queja: string },
): boolean {
  if (/[?¿]/.test(texto)) return false;
  const suyas = familias(queja);
  if (diceQueYa(texto)) {
    // «Ya pude entrar» no contesta a una queja de otra cosa.
    const dichas = YA_PUDO.filter(([, bien]) => bien.test(sinCortesia(texto)));
    return !dichas.length || !suyas.length || dichas.some((f) => suyas.includes(f));
  }
  if (preguntaron && AFIRMA_CORTO.test(sinCortesia(texto))) return true;
  const x = normal(texto);
  if (alguno(x, NIEGA) || OTRA_VEZ.test(x) || /\b(pero|aunque|but|although)\b/.test(x))
    return false;
  return texto.split(/[.,;!\n]+/).some((parte) => {
    const dicho = sinCortesia(parte);
    return suyas.some(([, bien]) => {
      const m = bien.exec(dicho);
      const cosa = m?.[1];
      return m !== null && (!cosa || normal(queja).includes(cosa));
    });
  });
}

/** «Ya pude», «ya funcionó». «Gracias» no lo es, una pregunta tampoco y nada que diga algo más. */
export const diceQueYa = (texto: string) => !/[?¿]/.test(texto) && YA_QUEDO.has(sinCortesia(texto));

const PARA_RECARGAR = /recarg|\bsaldo\b|billetera|\brecharge|\btop.?up|\bwallet\b|\bbalance\b/;
/** Una comisión, un descuento o un retiro son otro reclamo, aunque nombren la recarga. */
const NO_ES_RECARGA = /comision|descont|descuent|cobr|retir|\bfee\b|charge[ds]? me/;
/** Dice que no la hizo, que no la reconoce o que es de otra persona. */
const NO_ES_SUYA: readonly RegExp[] = [
  /\bno (es|era|fue) mi[ao]\b|\bno (la |lo )?reconozco\b|\bno fui yo\b|\botra persona\b/,
  /\b(no|nunca|jamas) (la |lo |las |los )?(he )?(hice|hecho|pedi|pedido|solicite|solicitado|autorice|autorizado|realice|realizado)\b/,
  /\b(recarga|pago movil|transferencia|deposito) (es )?(de|del) (mi |un |una |el |la |otro |otra )?(herman|espos|amig|companer|pasajer|client|conductor|mama|papa|hij|otr)/,
  /(\bnever|\bnot|n.?t) (make|made|do|done|recharge|request|requested|order|ordered|authorize|authorized|recognize)\b/,
  /\bnot mine\b|\bsomeone else|\bmy (brother|sister|friend|husband|wife)/,
];
export const niegaLaRecarga = (texto: string) => alguno(normal(texto), NO_ES_SUYA);
/**
 * El reclamo concreto de ese tema. No alcanza con hablar del tema: tiene que ser que no puede conectarse, que no
 * le llegó una recarga suya, que no le aprueban un papel, que no le llegó un dinero o que no le entran carreras.
 */
export function reclamaDe(tema: string, texto: string): boolean {
  const x = loQueAfirma(texto, true);
  if (tema === 'conectarse') return !/desconect|disconnect/.test(x) && alguno(x, NO_CONECTA);
  if (tema === 'saldo_recarga')
    return (
      alguno(x, NO_LLEGO) &&
      PARA_RECARGAR.test(x) &&
      !NO_ES_RECARGA.test(x) &&
      !niegaLaRecarga(texto)
    );
  if (!temasDe([texto]).includes(tema)) return false;
  if (tema === 'documentos_aprobacion') return alguno(x, NO_APRUEBAN);
  if (tema === 'dinero_ganancias') return alguno(x, DINERO_QUE_NO_LLEGO);
  if (tema === 'carreras_viajes') return alguno(x, SIN_CARRERAS);
  return tema === 'fallo_app' && alguno(x, FALLA_LA_APP);
}

/** Niega algo, en cualquier parte del mensaje. */
const NIEGA: readonly RegExp[] = [
  /\b(no+|nop|nope|nunca|jamas|tampoco|nada|ni|sin|not|never|cannot|nothing|none|without)\b/,
  /n['’]t\b|\b(cant|wont|dont|doesnt|didnt|isnt|couldnt)\b/,
];
/** Dice que sigue o que volvió a pasar. */
const OTRA_VEZ =
  /\b(sigue|siguen|sigo|seguimos|igual|todavia|aun|otra vez|de nuevo|nuevamente|again|still|yet|same)\b/;

/**
 * ¿Trae algo de fondo? «Gracias», un saludo, una reacción y «ya quedó» no. Todo lo demás sí, también un
 * audio (no se sabe qué dice) y un «no», un «ya no» o un «esto no». «No, gracias» no.
 */
export const tieneFondo = (texto: string) =>
  esSaludo(texto)
    ? alguno(normal(texto), NIEGA) && !/gracias|thank/.test(normal(texto))
    : !/^reaccion(o|\b)/.test(normal(texto)) && !diceQueYa(texto);

/**
 * Lo único que deja en pie una confirmación: el mensaje ENTERO es uno de estos. Es una lista cerrada; lo
 * que no está aquí no es un acuse, aunque lo parezca.
 */
const ACUSES = new Set([
  'gracias',
  'muchas gracias',
  'mil gracias',
  'ok',
  'okay',
  'ok gracias',
  'okay gracias',
  'listo',
  'listo gracias',
  'perfecto',
  'perfecto gracias',
  'excelente',
  'excelente gracias',
  'entendido',
  'entendido gracias',
  'dale gracias',
  'ya pude',
  'ya pude gracias',
  'gracias ya pude',
  'listo ya pude',
  'listo ya pude gracias',
  'ya pude conectarme',
  'ya pude conectarme gracias',
  'ya me conecte',
  'ya me conecte gracias',
  'ya quedo',
  'ya quedo gracias',
  'gracias ya quedo',
  'listo ya quedo',
  'ya funciono',
  'ya funciono gracias',
  'thanks',
  'thank you',
  'thank you so much',
  'ok thanks',
  'ok thank you',
  'okay thanks',
  'great thanks',
  'perfect thanks',
  'got it',
  'got it thanks',
  'it works now',
  'it works now thanks',
  'it works now thank you',
]);
export const esAcuse = (texto: string) =>
  !/[?¿]/.test(texto) &&
  ACUSES.has(
    normal(texto)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .join(' '),
  );

/** Temas que no dicen de qué se trata: pueden ser lo mismo de antes. */
const VAGOS = new Set(['fallo_app', 'como_funciona_info', 'pide_persona']);

/**
 * Lo que dice un mensaje escrito DESPUÉS de que algo quedó bien. `deAntes`: los temas que quedaron bien.
 * Por defecto no se reconoce, y lo que no se reconoce quita la confirmación.
 */
export function loQueDice(
  texto: string,
  deAntes: readonly string[],
  preguntaron = false,
): 'acuse' | 'contra' | 'otro_tema' | 'no_se_reconoce' {
  if (esAcuse(texto)) return 'acuse';
  if (texto.startsWith('(')) return 'no_se_reconoce';
  const x = normal(texto);
  const temas = temasDe([texto]).filter(esTema);
  const deLoMismo = temas.some((t) => deAntes.includes(t));
  const claros = temas.filter((t) => !VAGOS.has(t));
  if (deLoMismo && esReclamo(texto)) return 'contra';
  if ((deLoMismo || !claros.length) && diceQueSigue(texto, preguntaron)) return 'contra';
  // Un «no», un «aún» o el mismo tema sin una queja: no acusan, pero tampoco la dejan en pie.
  if (deLoMismo || alguno(x, NIEGA) || OTRA_VEZ.test(x)) return 'no_se_reconoce';
  return claros.length && !temas.includes('fallo_app') ? 'otro_tema' : 'no_se_reconoce';
}

/** Los documentos que nombra, con el nombre que les da la base. Uno que no está en su cuenta, no vale. */
const DOCUMENTOS: readonly (readonly [RegExp, RegExp])[] = [
  [/licencia|\blicen[sc]e\b/, /^licencia/],
  [/seguro|poliza|\brcv\b|insurance/, /seguro/],
  [/placa|\bplate\b/, /placa/],
  [/certificado|\bmedic/, /certificado|medico/],
  [/antecedente|penales|background/, /antecedente|penales/],
  [/carnet|circulacion|titulo|registration/, /registro|circulacion|titulo/],
  [/\brif\b/, /rif/],
  [/cedula|identidad|selfie|\bdni\b|pasaporte/, /cedula|identidad|selfie|\bdni\b|pasaporte/],
];
/** Los tipos que nombra un mensaje, cada uno como la prueba que tiene que cumplir el documento. */
export const documentosQueNombra = (texto: string): RegExp[] =>
  DOCUMENTOS.filter(([dicho]) => dicho.test(normal(texto))).map(([, tipo]) => tipo);
