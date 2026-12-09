/**
 * C-RETIRO-PAGO-MOVIL (7 dic 2026): los mensajes del retiro que paga el Gerente de Zona, en inglés.
 * Se suman a MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_RETIROS_PAGO_MOVIL: [string, string][] = [
  ['Elige el banco de tu pago móvil.', 'Choose the bank of your mobile payment account.'],
  [
    'En tu país el retiro va a tu banco con Stripe.',
    'In your country, withdrawals go to your bank through Stripe.',
  ],
  ['Escribe el nombre de tu banco.', 'Enter the name of your bank.'],
  [
    'Ese monto pasa lo más que se retira de una vez.',
    'That amount is over the most you can withdraw at once.',
  ],
  [
    'Ese retiro fue anulado por Divoox. No transfieras.',
    'Divoox canceled that withdrawal. Don’t send the transfer.',
  ],
  ['Ese retiro no es de tu zona.', 'That withdrawal isn’t from your zone.'],
  ['Ese retiro ya no está por pagar.', 'That withdrawal is no longer waiting to be paid.'],
  [
    'Ese retiro ya se pagó. No transfieras otra vez.',
    'That withdrawal was already paid. Don’t send another transfer.',
  ],
  ['Puedes retirar desde 1 dólar.', 'You can withdraw from $1.'],
  ['Revisa el celular del pago móvil.', 'Check the mobile payment phone number.'],
  [
    'Revisa la cédula: una letra y de 6 a 9 números.',
    'Check the ID number: one letter and 6 to 9 digits.',
  ],
  ['Tu cuenta está suspendida. Habla con Divoox.', 'Your account is suspended. Contact Divoox.'],
  [
    'Tu zona todavía no tiene Gerente de Zona para pagar retiros.',
    'Your zone doesn’t have a Zone Manager to pay withdrawals yet.',
  ],
  [
    'Revisa el celular del pago móvil: once números que empiezan por 04.',
    'Check the mobile payment phone number: eleven digits starting with 04.',
  ],
  [
    'Primero adjunta la captura de la transferencia de este retiro.',
    'First attach the screenshot of the transfer for this withdrawal.',
  ],
  [
    'No encontramos la captura. Vuelve a subirla antes de marcarlo pagado.',
    'We couldn’t find the screenshot. Upload it again before marking it paid.',
  ],
  [
    'Ya tienes un retiro esperando a tu Gerente de Zona. Cuando lo pague puedes pedir otro.',
    'You already have a withdrawal waiting for your Zone Manager. Once it’s paid you can request another.',
  ],
  ['Lo de tus regalos ya salió de tus ganancias.', 'Your gift earnings were already withdrawn.'],
  [
    'Tienes un retiro esperando a tu Gerente de Zona. Espera a que te lo pague para borrar tu cuenta.',
    'You have a withdrawal waiting for your Zone Manager. Wait until it’s paid to delete your account.',
  ],
  // C-CAJA-GERENTE (8 dic 2026)
  [
    'Solo se revisa la captura de un retiro ya pagado.',
    'Only the screenshot of a payout that was already paid can be reviewed.',
  ],
];
