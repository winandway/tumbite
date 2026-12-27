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
    ],
  ],
  [
    'dinero_ganancias',
    [/retir|ganancia|me deben|bono|regalo|promo|cupon|descuento/, /no me (han )?pagad/],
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
      /foto|placa|seguro|en revision/,
      /activ(ar|en|acion) (mi )?(cuenta|perfil)/,
    ],
  ],
  ['conectarse', [/conect|en linea|\bgps\b|ubicacion|permiso/]],
  [
    'carreras_viajes',
    [
      /carrera|viaje|servicio|pasajero|pedido|solicitud|cayendo|recoger|destino|tarifa|precio/,
      /no me (cae|llega|sale)|cuanto (cuesta|sale|vale|cobr)/,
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
/** Un tema de verdad (no «saludo», «dato suelto» o «sin clasificar»): solo estos pueden reabrirse. */
export const esTema = (t: string) => NOMBRES.has(t);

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
export const esSaludo = (texto: string) =>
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

const YA_QUEDO: readonly RegExp[] = [
  /\bya (funciono|funciona|pude|puedo|me funciona|quedo|entre|me llego|me cayo)\b/,
  /\bya (esta resuelto|se resolvio|me aparece|aparecio|lo logre)\b/,
  /(^|\b(esta|quedo|fue|ya|todo) )(resuelto|solucionado)\b|si me funciono/,
  /\b(it works now|it worked|works now|got it working|it is fixed|i can now)\b/,
];
const SIGUE_IGUAL: readonly RegExp[] = [
  /sigue (igual|sin|el mismo|pasando)|sigo (igual|sin|con el mismo)|todavia no|aun no/,
  /no (me )?funcion|nada que|no pude|no me deja|tampoco|lo mismo|no se (ha )?resol/,
  /\bno (esta |fue |quedo |ha sido )?(resuelto|solucionado)/,
  /\b(still not|still the same|still can|not working|not fixed)\b|(doesn.?t|didn.?t) work/,
];
/** «Sigue igual», «todavía no», «no pude». Gana si el mismo mensaje trae las dos cosas. */
export const diceQueSigue = (texto: string) => alguno(normal(texto), SIGUE_IGUAL);
/** «Ya pude», «ya funcionó». «Gracias» no lo es, y una pregunta («¿ya quedó?») tampoco. */
export const diceQueYa = (texto: string) =>
  !/[?¿]/.test(texto) && !diceQueSigue(texto) && alguno(normal(texto), YA_QUEDO);
