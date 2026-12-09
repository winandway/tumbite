import { conEnlacesDeGuia } from './buscadorDocs';
import { normalizar } from './conocimiento';
import type { IdiomaCamila } from './identidad';

/**
 * C-CODIGO-LLEGA (6 dic 2026, urgente de Richard) — todos los países. «No me llega el código» se
 * contesta desde el código, sin abrir un reporte de fallo: Camila explica «Verificar por WhatsApp»
 * (la persona nos manda su código desde el número de su cuenta), «Enviármelo por SMS» y cambiar el
 * número, y termina con el enlace a la guía pública «Confirma tu celular».
 */
const GUIA = 'account/verify-your-phone';

// Que no llega (frases fijas, sin expresiones con repeticiones) y de qué se habla (el código).
const NO_LLEGA = [
  ...['no me llega', 'no me llegan', 'no llega', 'no me ha llegado', 'no me han llegado'],
  ...['no me llego', 'nunca llega', 'nunca me llega', 'nunca me llego', 'no recibo'],
  ...['no he recibido', 'no recibi', 'no me sale el codigo', 'no me aparece el codigo'],
  ...['didn t get', 'did not get', 'don t get', 'do not get', 'not getting', 'never got'],
  ...['haven t received', 'have not received', 'didn t receive', 'did not receive'],
  ...['not receiving', 'never arrives', 'never arrived', 'never came', 'not arriving'],
  ...['not coming', 'doesn t arrive', 'does not arrive', 'didn t arrive', 'did not arrive'],
  ...['can t get', 'cannot get'],
];
const DEL_CODIGO = /\b(codigo|sms|code|text|verificacion|verification|confirmacion)\b/;

/** ¿La persona dice que no le llega el código del celular? */
export function noLeLlegaElCodigo(texto: string): boolean {
  const t = ` ${normalizar(texto)} `;
  return DEL_CODIGO.test(t) && NO_LLEGA.some((f) => t.includes(` ${f} `));
}

/** La respuesta, en el idioma de la persona, con el enlace a la guía. */
export function respuestaCodigoNoLlega(idioma: IdiomaCamila): string {
  const texto =
    idioma === 'en'
      ? [
          'If the code doesn’t arrive, tap “Verify with WhatsApp” on the “Confirm your cell phone” screen. WhatsApp opens with your code already typed: send the message as is, from the same number on your account, and go back to the app. In a few seconds your phone is confirmed and the screen moves on by itself.',
          'You can also tap “Text it to me instead” when the app lets you, or fix the number if it was wrong.',
        ].join('\n\n')
      : [
          'Si no te llega el código, toca «Verificar por WhatsApp» en la pantalla «Confirma tu celular». Se abre WhatsApp con tu código ya escrito: envía el mensaje tal cual, desde el mismo número de tu cuenta, y vuelve a la app. En unos segundos tu celular queda confirmado y la pantalla avanza sola.',
          'También puedes tocar «Enviármelo por SMS» cuando la app te lo permita, o corregir el número si estaba mal.',
        ].join('\n\n');
  return conEnlacesDeGuia(texto, idioma, [GUIA]);
}
