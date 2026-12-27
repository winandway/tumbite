/**
 * C-SMS-VENEZUELA-TEXTOS (22 nov 2026, Venezuela): lo que sale por SMS Masivo Venezuela pasa SIEMPRE por
 * esta compuerta. Tres reglas del proveedor y del bolsillo:
 *  1. Solo códigos, avisos y recordatorios: NUNCA montos, saldos ni datos de pago (sus términos). Un
 *     texto así no se manda por aquí.
 *  2. Un solo SMS: 160 caracteres como mucho.
 *  3. Sin acentos ni signos fuera del alfabeto básico de los SMS (con uno solo, el mensaje entero pasa
 *     a contar de 70 en 70 y se cobra doble o triple).
 * Los mensajes largos de siempre (paquete, regalo, viaje compartido, invitaciones, emergencia) tienen
 * aquí su versión corta, medida en su prueba con los datos más largos posibles.
 *
 * Qué NO tocar: el orden (primero se limpia, después se mira el dinero, al final se ajusta el largo) y
 * los recortes de cada versión corta: están calculados para que el enlace nunca se parta.
 */
export const LARGO_UN_SMS = 160;

/** Quita acentos y todo lo que no está en el alfabeto básico de los SMS. */
export function sinAcentos(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[«»“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/[~^`\\|{}[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Montos, saldos y datos de pago: lo que el proveedor no deja mandar. Se mira ya sin acentos. */
const DINERO: readonly RegExp[] = [
  /(?:\$|\bUSD|\bVES|\bCOP|\bPEN|\bBs\.?|\bS\/\.?) ?\d/i,
  /\d ?(?:USD|VES|COP|PEN|Bs|dolares|dolar|dollars|bolivares|pesos|soles)\b/i,
  /\b(?:saldo|balance|tarjeta|card|cvv|iban|zelle|pago movil|cuenta bancaria|numero de cuenta|bank account|account number)\b/i,
];
/**
 * C-SMS-ENLACE-NO-ES-DINERO (26 nov 2026): los enlaces no se miran. Su código es al azar y a veces
 * trae «9usd» o «Bs5»: el aviso salía frenado como si llevara un monto.
 */
const sinEnlaces = (texto: string) =>
  texto.replace(/(?:https?:\/\/|\b[a-z0-9-]+\.(?:com|dev|app|net|org)\/)\S*/gi, ' ');
const tieneDinero = (limpio: string) => DINERO.some((r) => r.test(sinEnlaces(limpio)));
export const hablaDeDinero = (texto: string) => tieneDinero(sinAcentos(texto));

function cortarEnPalabra(texto: string, largo: number): string {
  if (texto.length <= largo) return texto;
  const corte = texto.slice(0, largo + 1);
  const espacio = corte.lastIndexOf(' ');
  return (espacio > largo / 2 ? corte.slice(0, espacio) : texto.slice(0, largo))
    .replace(/[ ,;:-]+$/, '')
    .trim();
}

export type TextoSmsVenezuela =
  { texto: string; bloqueado?: undefined } | { texto?: undefined; bloqueado: 'dinero' | 'largo' };

/**
 * El texto tal como puede salir por el proveedor de Venezuela, o por qué no puede salir. Si pasa de un
 * SMS, se acorta sin partir el enlace (lo que venga después del enlace se pierde: por eso los mensajes
 * con algo importante después tienen su versión corta).
 */
export function textoParaSmsVenezuela(original: string): TextoSmsVenezuela {
  const limpio = sinAcentos(original);
  if (!limpio) return { bloqueado: 'largo' };
  if (tieneDinero(limpio)) return { bloqueado: 'dinero' };
  if (limpio.length <= LARGO_UN_SMS) return { texto: limpio };
  const m = /https?:\/\/\S+/.exec(limpio);
  if (!m) return { texto: cortarEnPalabra(limpio, LARGO_UN_SMS) };
  const enlace = m[0].replace(/[.,;]+$/, '');
  const libre = LARGO_UN_SMS - enlace.length - 1;
  if (libre < 20) return { bloqueado: 'largo' };
  return { texto: `${cortarEnPalabra(limpio.slice(0, m.index).trim(), libre)} ${enlace}` };
}

/** Un dato variable (nombre, empresa, zona) recortado a su cupo, ya sin acentos. */
const cupo = (s: string | null | undefined, largo: number, siFalta = '') =>
  sinAcentos(String(s ?? ''))
    .slice(0, largo)
    .trim() || siFalta;

/** El punto en el mapa con el enlace más corto que abre Google Maps (5 decimales: un metro). */
export const mapaCorto = (lat?: number | null, lng?: number | null) =>
  lat != null && lng != null
    ? `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`
    : 'sin GPS';

type Idioma = 'es' | 'en';

/**
 * C-VIAJE-TERCERO: a la persona para quien alguien pidió un viaje: quién lo pidió, la placa y el
 * enlace al final. Sin montos. Desde el 26 dic 2026 el viaje no lleva código; si nació antes con uno,
 * va primero (nunca se pierde al recortar).
 */
export const cortoViajeTercero = (
  i: Idioma,
  quienPide: string,
  placa: string,
  pin: string | null,
  enlace: string,
) =>
  i === 'en'
    ? `Divoox: ${pin ? `your code to get in is ${pin}. ` : ''}${cupo(quienPide, 15, 'Someone')} requested a ride for you${placa ? `, plate ${cupo(placa, 10)}` : ''}. Track: ${enlace}`
    : `Divoox: ${pin ? `tu codigo para subir es ${pin}. ` : ''}${cupo(quienPide, 15, 'Alguien')} te pidio un viaje${placa ? `, placa ${cupo(placa, 10)}` : ''}. Siguelo: ${enlace}`;

/** Paquete de persona a persona: quién lo manda, dónde seguirlo y el PIN (lo último, nunca se pierde). */
export const cortoEnvioDestinatario = (i: Idioma, nombre: string, enlace: string, pin: string) =>
  i === 'en'
    ? `Divoox: ${cupo(nombre, 15, 'Someone')} sent you a package. Track: ${enlace} Delivery PIN: ${pin}`
    : `Divoox: ${cupo(nombre, 15, 'Alguien')} te envio un paquete. Siguelo: ${enlace} PIN de entrega: ${pin}`;

export const cortoViajeCompartido = (i: Idioma, nombre: string, enlace: string) =>
  i === 'en'
    ? `Divoox: ${cupo(nombre, 15, 'Someone')} shared a ride with you. Follow it: ${enlace}`
    : `Divoox: ${cupo(nombre, 15, 'Alguien')} compartio su viaje contigo. Siguelo: ${enlace}`;

export const cortoRegalo = (i: Idioma, de: string, restaurante: string, enlace: string) =>
  i === 'en'
    ? `Divoox: ${cupo(de, 12, 'Someone')} sent you a gift from ${cupo(restaurante, 20)}. Track: ${enlace}`
    : `Divoox: ${cupo(de, 12, 'Alguien')} te mando un regalo de ${cupo(restaurante, 20)}. Siguelo: ${enlace}`;

export const cortoPaqueteEmpresa = (i: Idioma, empresa: string, enlace: string) =>
  i === 'en'
    ? `Divoox: ${cupo(empresa, 25, 'A company')} sent you a package. Track: ${enlace}`
    : `Divoox: ${cupo(empresa, 25, 'Una empresa')} te envio un paquete. Siguelo: ${enlace}`;

export const cortoInvitarConductor = (i: Idioma, empresa: string, enlace: string) =>
  i === 'en'
    ? `${cupo(empresa, 22, 'A company')} invited you to Divoox Driver. Get the app and join: ${enlace}`
    : `${cupo(empresa, 22, 'Una empresa')} te invito a Divoox Driver. Instala la app y entra: ${enlace}`;

type Emergencia = {
  nombre: string;
  telefono: string | null | undefined;
  lat?: number | null;
  lng?: number | null;
};
const quien = (p: Emergencia, largo = 15) =>
  // El teléfono, solo sus cifras: con espacios o guiones pasaba del cupo y salía cortado (16 = el más
  // largo del mundo con su «+»).
  `${cupo(p.nombre, largo, 'sin nombre')} tel ${cupo(p.telefono?.replace(/[^\d+]/g, ''), 16, 'no dio')}`;

/** La antigüedad de la ubicación en 10 caracteres como mucho. */
const edadCorta = (s: number | null | undefined) => {
  if (s == null) return 'sin hora';
  const min = Math.max(1, Math.floor(s / 60));
  if (min < 60) return `hace ${min}min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `hace ${h}h` : `hace ${Math.min(999, Math.floor(h / 24))}d`;
};

/**
 * Pánico al responsable de la zona. C-EMERGENCIA-UBICACION-CON-HORA: la ubicación lleva su antigüedad y,
 * dice de quién es.
 */
export const cortoPanico = (
  p: Emergencia & {
    edadS?: number | null;
    /** De quién es la ubicación («pasajero», «conductor», «repartidor»): se dice siempre. */
    de?: string;
    deConductor?: boolean;
    delDestino?: boolean;
    ubicacionNueva?: boolean;
    /** El número que la app ya abrió («911»): va ANTES del enlace, lo de después se pierde. */
    llamadaAbierta?: string | null;
  },
  rol: string,
  zona: string,
) => {
  const inicio = `Divoox PANICO ${cupo(zona, 16)}:`;
  const mapa = mapaCorto(p.lat, p.lng);
  if (p.lat == null || p.lng == null)
    return `${inicio} ${cupo(rol, 13)} ${quien(p)} pide ayuda${p.llamadaAbierta ? ` y abrio la llamada al ${cupo(p.llamadaAbierta, 3)}` : ''}. ${mapa} Llamalo ya.`;
  const edad = [
    p.delDestino ? 'fin viaje' : p.deConductor ? 'conductor' : cupo(p.de, 10, ''),
    edadCorta(p.edadS),
  ]
    .filter(Boolean)
    .join(' ');
  if (p.ubicacionNueva) return `${inicio} ubicacion nueva de ${quien(p)}. ${mapa} ${edad}.`;
  if (p.llamadaAbierta)
    return `Divoox PANICO ${cupo(zona, 6)}: ${cupo(rol.replace(/^el /, ''), 10)} ${quien(p, 9)} abrio la llamada al ${cupo(p.llamadaAbierta, 3)}. ${mapa} ${edad}.`;
  return `${inicio} ${cupo(rol.replace(/^el /, ''), 10)} ${quien(p)}. ${mapa} ${edad}. Llamalo.`;
};

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: tocó sin nada en curso. Un solo SMS, sin enlace: así la compuerta
 * nunca le quita el «puede ser un toque sin querer».
 */
export const cortoToqueSinCurso = (p: Emergencia & { rol: string }, zona: string) =>
  `Divoox${zona ? ` ${cupo(zona, 16)}` : ''}: ${cupo(p.rol, 10)} ${quien(p)} toco emergencia sin viaje en curso, puede ser un toque sin querer. Llamalo.`;

/**
 * «Llamar ya» al equipo: qué pasa y el teléfono de quien puede estar en peligro van primero; los nombres,
 * recortados. En un viaje para otra persona, también quién lo pidió. Con los datos más largos, 158.
 */
export const cortoLlamarYa = (p: {
  motivo: 'ayuda' | 'sin_respuesta';
  rol: string;
  nombre: string;
  telefono: string | null | undefined;
  /** Quien pidió el viaje para otra persona. */
  pidio?: { nombre: string; telefono: string | null | undefined } | null;
  zona?: string | null;
}) => {
  const tel = (t: string | null | undefined) => cupo(t?.replace(/[^\d+]/g, ''), 16, 'no dio');
  return [
    `Divoox PANICO ${p.motivo === 'ayuda' ? 'PIDE AYUDA' : 'SIN RESPUESTA'}: ${cupo(p.rol, 9)} tel ${tel(p.telefono)}, ${cupo(p.nombre, 20, 'sin nombre')}.`,
    p.pidio
      ? `Lo pidio ${cupo(p.pidio.nombre, 15, 'sin nombre')} tel ${tel(p.pidio.telefono)}.`
      : '',
    p.zona ? `${cupo(p.zona, 16)}.` : '',
    'Llamar ya.',
  ]
    .filter(Boolean)
    .join(' ');
};

/** Pánico a quien atiende los de la ciudad: el enlace a su caso va entero, al final. */
export const cortoAlertaZona = (
  i: Idioma,
  p: { ciudad: string; nombre: string; rol: string; hora: string; enlace: string },
) =>
  i === 'en'
    ? `Divoox PANIC ${cupo(p.ciudad, 14)}: ${cupo(p.nombre, 12)}, ${cupo(p.rol, 9)}, ${cupo(p.hora, 10)}. ${p.enlace}`
    : `Divoox PANICO ${cupo(p.ciudad, 14)}: ${cupo(p.nombre, 12)}, ${cupo(p.rol, 9)}, ${cupo(p.hora, 10)}. ${p.enlace}`;

/** Emergencia al líder y al segundo contacto de la línea. */
export const cortoEmergenciaLinea = (p: Emergencia, linea: string) =>
  `Divoox EMERGENCIA linea ${cupo(linea, 15)}: ${quien(p)} pide ayuda. ${mapaCorto(p.lat, p.lng)} Llamalo ya.`;
