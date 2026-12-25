import { conEnlacesDeGuia, guiaPorRuta, respuestaDeGuia } from './buscadorDocs';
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

const ES_CODIGO = /\b(codigo|code)\b/;
// El código de un cupón o el del viaje (el que se le dice al conductor) son otra cosa.
const OTRO_CODIGO =
  /\b(descuento|cupon(es)?|promo\w*|regalo|referid\w*|invitacion|conductor|chofer|pasajero|viaje|carrera|discount|coupon|referral|driver|rider|ride|trip)\b/;
const RECHAZO = [
  ...['no me acepta', 'no acepta', 'no lo acepta', 'no me lo acepta', 'no me deja', 'no coincide'],
  ...['incorrecto', 'invalido', 'erroneo', 'equivocado', 'no es valido', 'no sirve', 'no funciona'],
  ...['no me funciona', 'vencio', 'vencido', 'expiro', 'expirado', 'caduco', 'caducado'],
  ...['wrong', 'invalid', 'incorrect', 'not working', 'doesn t work', 'does not work', 'expired'],
  ...['not accepted', 'won t accept', 'doesn t accept', 'does not accept', 'doesn t match'],
  ...['does not match', 'not valid'],
];

/** ¿La persona dice que la app no le acepta el código del celular (no que no le llega)? */
export function codigoRechazado(texto: string): boolean {
  const t = ` ${normalizar(texto)} `;
  return ES_CODIGO.test(t) && !OTRO_CODIGO.test(t) && RECHAZO.some((f) => t.includes(` ${f} `));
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

const APP_PARA_RECIBIR =
  /\b(app|aplicacion|apk)\b.{0,60}\b(recibir|aceptar|tomar|receive|accept)\b.{0,12}\b(pedidos|carreras|viajes|servicios|trips|rides|orders)\b|\b(cual es|which is|which app)\b.{0,30}\b(de|para|for) (los |las )?(conductor(es)?|chofer(es)?|repartidor(es)?|drivers?|couriers?)\b/;

/** ¿Busca la app con la que se reciben carreras o pedidos? Es Divoox Driver, no la de clientes. */
export const buscaAppDeConductor = (texto: string) => APP_PARA_RECIBIR.test(normalizar(texto));

const CANCELAR =
  /\b(quiero|quisiera|necesito|deseo|como|puedo|donde|how (do|can) i|i want to|want to|can i)\b.{0,25}\bcancel\w*\b.{0,25}\b(busqueda|viaje|carrera|servicio|solicitud|taxi|moto|carro|ride|trip|search|request)\b/;
const CON_COBRO = /\b(cobr\w+|reembols\w+|devuel\w+|multa|penaliz\w+|charg\w+|refund\w*|fee)\b/;

/** ¿Pregunta cómo cancelar el viaje que está pidiendo? Si habla de un cobro, lo ve el equipo. */
export function quiereCancelarBusqueda(texto: string): boolean {
  const t = normalizar(texto);
  return CANCELAR.test(t) && !CON_COBRO.test(t) && !esCasoDeDinero(texto);
}

/** Cómo se cancela, desde la guía pública (el botón, que es gratis mientras se busca, y su enlace). */
export function respuestaCancelarBusqueda(idioma: IdiomaCamila): string {
  const guia = guiaPorRuta(GUIA_CANCELAR, idioma);
  return guia ? respuestaDeGuia(guia, idioma) : '';
}

/** La guía de «cómo pedir»: la de carro si pregunta por taxi o carro; si no, la de moto. */
export const guiaDePedir = (texto: string) => {
  const t = normalizar(texto);
  return /\b(taxi|taxis|carro|carros|auto|car|cab)\b/.test(t) && !/\bmoto/.test(t)
    ? 'ordering/ride-car'
    : 'ordering/ride-moto';
};
