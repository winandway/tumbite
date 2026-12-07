/**
 * C-CELULAR-RESPUESTA-SOLA (7 dic 2026, orden de Richard) — todos los países. Quien escribe porque no
 * puede confirmar su celular o no le llega el código recibe los pasos al momento, en el mismo caso y
 * por correo. El caso queda «respondido»; si la persona vuelve a escribir, se abre para el equipo.
 */
import { normalizar } from './camila/conocimiento';

const ACCION =
  /\b(confirmar|confirmo|verificar|verifico|certificar|validar|confirm|verify)\b.{0,40}\b(celular|telefono|numero|nro|phone|number)\b/;
const CODIGO = /\b(codigo|code)\b/;
const NO_LLEGA =
  /\b(no (me )?(ha |a )?(llega|llegado|llego|sale|aparece)|no recibo|no he recibido)\b/;
// Otros códigos que no son el del celular: esos los ve una persona.
const OTRO_CODIGO = /\b(entrega|recogida|viaje|pedido|contrasena|clave|pin|descuento|referido)\b/;

export function pideAyudaCelular(texto: string): boolean {
  const t = normalizar(texto);
  if (OTRO_CODIGO.test(t)) return false;
  return ACCION.test(t) || (CODIGO.test(t) && NO_LLEGA.test(t));
}

export function respuestaAyudaCelular(idioma: 'es' | 'en', confirmado: boolean): string {
  if (confirmado)
    return idioma === 'en'
      ? 'Good news: your phone is already confirmed. You don’t need to send us anything else. If something still isn’t working, reply here and we’ll take a look.'
      : '¡Buenas noticias! Tu celular ya está confirmado. No tienes que enviarnos nada más. Si algo todavía no funciona, respóndenos aquí y lo revisamos.';
  return (
    idioma === 'en'
      ? [
          'Let’s confirm your phone:',
          '1. Go to https://divoox.com and sign in with your email and password. If you don’t have an account yet, create it.',
          '2. On the “Confirm your cell phone” screen, tap “Verify with WhatsApp”.',
          '3. WhatsApp opens with the message already typed: send it as is, from the number on your account.',
          'If that number doesn’t have WhatsApp, reply here with your number and our team will help you.',
        ]
      : [
          'Vamos a confirmar tu celular:',
          '1. Entra a https://divoox.com e inicia sesión con tu correo y contraseña. Si todavía no tienes cuenta, créala.',
          '2. En la pantalla «Confirma tu celular» toca «Verificar por WhatsApp».',
          '3. Se abre WhatsApp con el mensaje ya escrito: envíalo tal cual, desde el número de tu cuenta.',
          'Si ese número no tiene WhatsApp, respóndenos aquí con tu número y nuestro equipo te ayuda.',
        ]
  ).join('\n');
}
