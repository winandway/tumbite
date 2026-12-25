import { conEnlacesDeGuia } from './buscadorDocs';
import { normalizar } from './conocimiento';
import { esCasoDeDinero } from './dinero';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-ATAJOS-REPETIDOS (25 dic 2026, Richard: «dame los cinco problemas más repetidos y búscale
 * automatización») — todos los países. La bandeja de problemas repetidos mostró casos que Camila no
 * reconocía y que la app ya resuelve: el código que «no acepta», la app equivocada para recibir
 * carreras, cómo cancelar una búsqueda y cómo pedir un taxi. Se contestan desde el código, solo con
 * pasos y botones que existen en la app, y con su guía pública. Nada de aquí toca dinero.
 */
const GUIA_CODIGO = 'account/verify-your-phone';
const GUIA_CANCELAR = 'ordering/cancel-a-ride';

/** Un atajo solo contesta una consulta corta y simple; un mensaje largo trae algo más. */
const corto = (t: string) => t.split(' ').length <= 18;
/** Miedo, acoso, robo, accidente o alguien entrando a la cuenta: nunca una respuesta fija. */
const DELICADO =
  /\b(miedo|asust\w+|acos\w+|rob\w+|asalt\w+|amenaz\w+|peligr\w+|accident\w+|pistola|arma|armado|siguiendo|sigue|secuestr\w+|borrach\w+|montad\w+|no para|choc\w+|choque|emergencia|policia|hacke\w+|alguien|tranquil\w+|no lo pedi|sin pedirlo|scared|afraid|drunk|gun|weapon|following|kidnap\w*|won t stop|harass\w*|robbed|stolen|danger\w*|accident|crash\w*|emergency|police|hacked|someone|did not request|didn t request)\b/;
/** Dinero dicho de cualquier forma: lo ve el equipo. */
const CON_COBRO =
  /\b(cobr\w+|reembols\w+|devuel\w+|devolv\w+|regres\w+|plata|dinero|pag\w+|recarg\w+|saldo|multa|penaliz\w+|comision\w*|tarifa\w*|charg\w+|refund\w*|fee|fees|money|pay\w*|balance)\b/;

const ES_CODIGO = /\b(codigo|code)\b/;
// Solo el código que confirma el celular. Cupón, regalo, viaje, entrega, recarga, QR, Gerente,
// contraseña o correo son otros códigos, con su propio flujo.
const OTRO_CODIGO =
  /\b(descuento|cupon(es)?|promo\w*|regalo|gift|referid\w*|invitacion|conductor|chofer|motorizado|repartidor|pasajero|viaje|carrera|entrega|pedido|comida|puerta|pin|qr|gerente|equipo|zona|contrasena|clave|correo|email|recuperar|tarjeta|iniciar|recogida|senor|senora|cajero|restaurante|instagram|facebook|google|postal|borrar|eliminar|start|pickup|zip|discount|coupon|referral|driver|courier|rider|ride|trip|delivery|door|order|password|card|manager)\b/;
const RECHAZO = [
  ...['no me acepta', 'no acepta', 'no lo acepta', 'no me lo acepta', 'no coincide'],
  ...['incorrecto', 'invalido', 'erroneo', 'equivocado', 'no es valido', 'no sirve', 'no funciona'],
  ...['no me funciona', 'vencio', 'vencido', 'expiro', 'expirado', 'caduco', 'caducado'],
  ...['wrong', 'invalid', 'incorrect', 'not working', 'doesn t work', 'does not work', 'expired'],
  ...['not accepted', 'won t accept', 'doesn t accept', 'does not accept', 'doesn t match'],
  ...['does not match', 'not valid'],
];

const DEL_CELULAR =
  /\b(celular|telefono|numero|sms|whatsapp|verific\w+|confirm\w+|registr\w+|phone|sign up|signup)\b/;
const CON_COMPLEMENTO = /\b(codigo|code) (del?|de la|de los|para|of|for|to)\b/;
const CODIGO_SUELTO_EN = /\bcode\b/;
const CODIGO_PROPIO_EN = /\b(the|my|verification|confirmation) code\b/;
/**
 * Solo si nombra el celular o la verificación, o si es un mensaje muy corto que dice «el código» a
 * secas («el código no coincide»). «El código del cajero» o «my zip code» no son este.
 */
const esElDelCelular = (n: string) =>
  DEL_CELULAR.test(n) ||
  (n.split(' ').length <= 9 &&
    !CON_COMPLEMENTO.test(n) &&
    (!CODIGO_SUELTO_EN.test(n) || CODIGO_PROPIO_EN.test(n)));

/** ¿La persona dice que la app no le acepta el código del celular (no que no le llega)? */
export function codigoRechazado(texto: string): boolean {
  const n = normalizar(texto);
  const t = ` ${n} `;
  return (
    corto(n) &&
    ES_CODIGO.test(t) &&
    esElDelCelular(n) &&
    !OTRO_CODIGO.test(t) &&
    !DELICADO.test(t) &&
    !CON_COBRO.test(t) &&
    RECHAZO.some((f) => t.includes(` ${f} `))
  );
}

/** Solo sirve el último código: cada envío nuevo deja sin efecto el anterior. */
export function respuestaCodigoRechazado(idioma: IdiomaCamila): string {
  const texto =
    idioma === 'en'
      ? [
          'Only the last code we sent you works: each time you ask for a new one, the previous one stops working, and each code lasts just a few minutes.',
          'Tap “Send another code,” wait for the new message and type that one, with no spaces.',
          'If it still doesn’t go through, tap “Verify with WhatsApp”: WhatsApp opens with your code already typed. Send the message as is, from the same number on your account, and go back to the app. Your phone is confirmed in a few seconds.',
        ].join('\n\n')
      : [
          'Solo sirve el último código que te mandamos: cada vez que pides uno nuevo, el anterior deja de servir, y cada código dura pocos minutos.',
          'Toca «Mandar otro código», espera el mensaje nuevo y escribe ese, sin espacios.',
          'Si sigue sin entrar, toca «Verificar por WhatsApp»: se abre WhatsApp con tu código ya escrito. Envía el mensaje tal cual, desde el mismo número de tu cuenta, y vuelve a la app. En unos segundos tu celular queda confirmado.',
        ].join('\n\n');
  return conEnlacesDeGuia(texto, idioma, [GUIA_CODIGO]);
}

// Solo la pregunta «¿cuál es / dónde está la app para recibir carreras?». Un fallo («no me deja
// aceptar») va a su reporte, y la app de un comercio es Divoox Merchant.
const APP_PARA_RECIBIR =
  /\b(cual es|cual seria|como se llama|donde (esta|consigo|descargo|bajo)|no (encuentro|consigo|se cual es)|which (is|app)|what (is|app)|can t find|cannot find|where is)\b.{0,25}\b(app|aplicacion|apk)\b.{0,25}\b(para|de|to|for)\b.{0,12}\b(recibir|aceptar|tomar|hacer|receive|accept|get|receiving|accepting)\b.{0,12}\b(pedidos|carreras|viajes|servicios|trips|rides|orders)\b|\b(cual es|como se llama|which is|what is)\b (la |the )?(app|aplicacion)\b.{0,12}\b(de|para|for) (los |las )?(conductor(es)?|chofer(es)?|repartidor(es)?|motorizados?|drivers?|couriers?)\b/;
const NO_ES_DRIVER =
  /\b(no me deja|no deja|se cierra|se cae|falla|error|crash\w*|restaurante?s?|comercios?|negocios?|tiendas?|farmacias?|local|merchant|business|store|restaurant)\b/;

/** ¿Busca la app con la que se reciben carreras o pedidos? Es Divoox Driver, no la de clientes. */
export function buscaAppDeConductor(texto: string): boolean {
  const t = normalizar(texto);
  return (
    corto(t) &&
    APP_PARA_RECIBIR.test(t) &&
    !NO_ES_DRIVER.test(t) &&
    !DELICADO.test(t) &&
    !CON_COBRO.test(t)
  );
}

// Solo el viaje que se está pidiendo. Plus, anuncios, comida, una solicitud o la cuenta son otra cosa.
const CANCELAR =
  /\b(quiero|quisiera|necesito|deseo|como|puedo|donde|how (do|can) i|i want to|want to|can i)\b.{0,20}\bcancel(ar|o|a|e|arl[oa])?\b.{0,20}\b(busqueda|viaje|carrera|taxi|moto|carro|ride|trip|search)\b/;
const NO_ES_BUSQUEDA =
  /\b(plus|anuncios?|comida|pedido|restaurante?|gerente|cuenta|suscripcion|membresia|solicitud|envio|paquete|programad\w*|reserva\w*|fijo|manana|scheduled|reservation|tomorrow|farmacia|por que|porque|cancelaron|cancelo el conductor|conductor|chofer|motorizado|driver|subscription|membership|account|food|order|package|why|because)\b/;

/** ¿Pregunta cómo cancelar el viaje que está pidiendo? Con dinero o algo delicado, lo ve el equipo. */
export function quiereCancelarBusqueda(texto: string): boolean {
  const t = normalizar(texto);
  return (
    corto(t) &&
    CANCELAR.test(t) &&
    !NO_ES_BUSQUEDA.test(t) &&
    !CON_COBRO.test(t) &&
    !DELICADO.test(t) &&
    !esCasoDeDinero(texto)
  );
}

/** Cómo se cancela mientras se busca conductor, con los botones de la app y la guía completa. */
export function respuestaCancelarBusqueda(idioma: IdiomaCamila): string {
  const texto =
    idioma === 'en'
      ? [
          'While we are still looking for your driver, canceling is free. On the search screen, tap “Cancel ride” at the bottom and confirm with “Yes, cancel the ride.”',
          'If nobody takes the ride, the search closes by itself after ten minutes.',
          'If a driver already accepted, the guide explains how canceling works from there. And if you are already riding and something is not right, tap “Emergency.”',
        ].join('\n\n')
      : [
          'Mientras todavía buscamos a tu conductor, cancelar es gratis. En la pantalla de búsqueda toca «Cancelar el viaje», abajo, y confirma con «Sí, cancelar el viaje».',
          'Si nadie toma el viaje, la búsqueda se cierra sola a los diez minutos.',
          'Si un conductor ya aceptó, la guía explica cómo queda la cancelación desde ahí. Y si ya vas con tu conductor y algo no está bien, toca «Emergencia».',
        ].join('\n\n');
  return conEnlacesDeGuia(texto, idioma, [GUIA_CANCELAR]);
}

export type AtajoRepetido = 'codigo' | 'driver' | 'cancelar';

/** El atajo que le toca al mensaje, si alguno. Cancelar no es para el conductor. */
export function atajoRepetido(texto: string, esConductor: boolean): AtajoRepetido | null {
  if (codigoRechazado(texto)) return 'codigo';
  if (buscaAppDeConductor(texto)) return 'driver';
  if (!esConductor && quiereCancelarBusqueda(texto)) return 'cancelar';
  return null;
}

/** La guía de «cómo pedir»: la de carro si pregunta por taxi o carro; si no, la de moto. */
export const guiaDePedir = (texto: string) => {
  const t = normalizar(texto);
  return /\b(taxi|taxis|carro|carros|auto|car|cab)\b/.test(t) &&
    !/\b(moto\w*|comida|food|no tengo)\b/.test(t)
    ? 'ordering/ride-car'
    : 'ordering/ride-moto';
};
