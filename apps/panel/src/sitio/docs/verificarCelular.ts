import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CAMBIAR-CELULAR (24 dic 2026, Richard): suma «cambiar de número» con el celular ya confirmado
 * (Configuración → «Cambiar número de celular», con la contraseña y el código al número nuevo). Sus
 * dos capturas («ajustes» y «nuevo») las toma `scripts/recorrido/capturas-cambiar-celular.mjs`.
 * C-CODIGO-LLEGA (6 dic 2026): suma «Verificar por WhatsApp» y «un número, una cuenta» (solo texto; la
 * captura del botón se toma con el recorrido de capturas, anotado en FILA.md).
 * C-TELEFONO-AL-REGISTRARSE (22 nov 2026) — Venezuela y Estados Unidos (donde el SMS está activo). La
 * guía pública «Confirma tu celular» (sección «Tu cuenta»), en español e inglés, para clientes y
 * conductores.
 * C-COMERCIO-CONTACTOS (21 dic 2026): suma el caso del comercio (celular y correo antes de su panel).
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-verificar-celular.mjs` con la app web del
 * cliente contra el servidor local del recorrido (WhatsApp y SMS simulados) (español con un celular de Venezuela, inglés con uno de
 * Estados Unidos, C-CAPTURAS-POR-IDIOMA) y las deja en
 * `apps/panel/public/docs/recorrido-celular-<nombre>-<es|en>.webp`. Ninguna guía sin capturas: entra en
 * Docs solo cuando `VERIFICAR_CELULAR_PUBLICADA` es true, y su prueba se pone en rojo si faltan.
 */
export const VERIFICAR_CELULAR_PUBLICADA = true;

export const CAPTURAS_VERIFICAR_CELULAR = [
  'codigo',
  'sms',
  'cambiar',
  'listo',
  'franja',
  'ajustes',
  'nuevo',
] as const;
type NombreCaptura = (typeof CAPTURAS_VERIFICAR_CELULAR)[number];

const foto = (nombre: NombreCaptura, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-celular-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_VERIFICAR_CELULAR: Record<Idioma, Guia> = {
  es: {
    id: 'verify-your-phone',
    titulo: 'Confirma tu celular',
    resumen:
      'Al crear tu cuenta en la app de Divoox, en Divoox Driver o en Divoox Merchant te enviamos un código de 6 números por WhatsApp (o por SMS, si lo prefieres). Lo escribes o lo copias y listo: tu cuenta queda protegida.',
    explicacion: [
      'Confirmar el celular protege tu cuenta: así sabemos que el número es tuyo, podemos avisarte de tus pedidos y viajes, y nadie puede crear cuentas a tu nombre.',
      'Apenas creas tu cuenta, la app te muestra «Confirma tu celular» y te envía el código por WhatsApp, desde la cuenta oficial de Divoox, al número que escribiste. En el mensaje toca «Copiar código» y pégalo en la app. Si WhatsApp no está disponible, el código te llega por SMS, y en muchos teléfonos aparece solo encima del teclado.',
      'El código vale 10 minutos. Si no te llega por WhatsApp, espera unos segundos y toca «Enviármelo por SMS»: la app te dice cuánto falta para poder pedirlo. Si escribiste mal el número, toca «¿Número equivocado? Cámbialo», corrígelo y te enviamos el código al número nuevo.',
      '¿No te llega el código? Toca «Verificar por WhatsApp». Se abre WhatsApp con tu código ya escrito, dirigido a la cuenta oficial de Divoox: envía el mensaje tal cual, desde el mismo número de tu cuenta, y vuelve a la app. En unos segundos tu celular queda confirmado y la pantalla avanza sola. Funciona igual en la app de Divoox, en Divoox Driver y en divoox.com.',
      'Si después de varios intentos sigue sin llegar, en la misma pantalla tienes cómo escribirnos. Nunca te quedas sin salida.',
      '¿Cambiaste de número? Lo actualizas tú mismo, también si ya lo habías confirmado. Abre el menú de tu cuenta y entra a «Configuración»; en «Cambiar número de celular» escribe tu número nuevo y tu contraseña, y toca «Cambiar número». Te enviamos un código al número nuevo para confirmarlo, igual que al crear tu cuenta. No necesitas tener a mano el número anterior, y te avisamos del cambio a tu correo. Funciona igual en la app de Divoox, en Divoox Driver, en Divoox Merchant y en divoox.com.',
      'Cada número de celular se confirma en una sola cuenta. Si tu número ya está confirmado en otra cuenta de Divoox, entra con esa cuenta o escríbenos a Soporte.',
      'Si ya tenías tu cuenta de cliente o de conductor de antes, no tienes que hacer nada para seguir usándola. Puedes confirmar tu celular cuando quieras desde el aviso de arriba de la app.',
      'Si tienes un negocio en Divoox (Divoox Merchant o tu panel en divoox.com), confirmas tu celular y tu correo antes de entrar a tu panel, también si tu cuenta es de antes. Por ese WhatsApp te avisamos al instante de cada pedido nuevo, y a ese correo te llegan los recibos y los avisos importantes de tu negocio. Te toma menos de un minuto.',
      'Nunca te vamos a pedir ese código por teléfono, por chat ni por correo. No se lo des a nadie.',
    ],
    capturas: [
      foto(
        'codigo',
        'es',
        'La pantalla Confirma tu celular con el aviso de que el código se envió por WhatsApp al número que termina en 0142, la casilla para el código de 6 números, el botón Confirmar y la cuenta atrás para pedirlo por SMS.',
        'Te enviamos el código por WhatsApp: cópialo del mensaje y pégalo aquí.',
      ),
      foto(
        'sms',
        'es',
        'La misma pantalla después de tocar Enviármelo por SMS: ahora dice que el código se mandó por SMS al número que termina en 0142.',
        '¿No te llegó por WhatsApp? Pídelo por SMS.',
      ),
      foto(
        'cambiar',
        'es',
        'La misma pantalla con el formulario para cambiar el número: el país del celular, la casilla del número y el botón Guardar y mandar el código.',
        '¿Número equivocado? Lo cambias ahí mismo.',
      ),
      foto(
        'listo',
        'es',
        'La pantalla Tu celular quedó confirmado con una marca verde y el botón Continuar.',
        'Listo: tu celular quedó confirmado.',
      ),
      foto(
        'franja',
        'es',
        'La app con una franja arriba que dice Confirma tu celular para proteger tu cuenta, con el botón Confirmar y una equis para cerrarla.',
        'Si tu cuenta es de antes, solo ves este aviso, y lo puedes cerrar.',
      ),
      foto(
        'ajustes',
        'es',
        'La tarjeta Cambiar número de celular de Configuración: el número de hoy con la marca Celular confirmado, la casilla Número nuevo, la casilla de la contraseña y el botón Cambiar número.',
        '¿Cambiaste de número? En Configuración escribes el nuevo y tu contraseña.',
      ),
      foto(
        'nuevo',
        'es',
        'La pantalla Confirma tu celular después del cambio: el código de 6 números se envió al número nuevo, que termina en 0142.',
        'Te enviamos el código al número nuevo para confirmarlo.',
      ),
    ],
    preguntas: [
      '¿Por qué me piden un código por WhatsApp o SMS al crear mi cuenta?',
      '¿Qué hago si no me llega el código?',
      '¿Cómo confirmo mi celular por WhatsApp?',
      '¿Cómo cambio el número si lo escribí mal?',
      '¿Cómo cambio mi número de celular si ya lo había confirmado?',
      '¿Tengo que confirmar mi celular si ya tenía cuenta?',
    ],
    pasos: [
      'Crea tu cuenta en la app de Divoox o en Divoox Driver con tu número de celular.',
      'En «Confirma tu celular», abre el mensaje de Divoox en WhatsApp con tu código de 6 números.',
      'Toca «Copiar código» y pégalo en la app, o escríbelo. Se confirma solo al completar los 6 números.',
      'Si no llega, toca «Verificar por WhatsApp» y envía el mensaje tal cual, o «Enviármelo por SMS» cuando la app te lo permita, o cambia el número si estaba mal.',
      'Cuando veas «Tu celular quedó confirmado», toca «Continuar» y sigue usando la app.',
      'Si más adelante cambias de número: menú de tu cuenta, «Configuración», «Cambiar número de celular». Escribe el número nuevo y tu contraseña, y confírmalo con el código que te llega.',
    ],
    nota: 'Divoox nunca te pide el código por teléfono ni por chat. Si alguien te lo pide, no se lo des.',
  },
  en: {
    id: 'verify-your-phone',
    titulo: 'Confirm your cell phone',
    resumen:
      'When you create your account in the Divoox app, Divoox Driver or Divoox Merchant, we send you a 6-digit code on WhatsApp (or by text, if you prefer). Enter it or copy it and you’re set: your account is protected.',
    explicacion: [
      'Confirming your cell phone protects your account: it tells us the number is yours, lets us update you about your orders and rides, and keeps anyone from opening accounts in your name.',
      'Right after you create your account, the app shows “Confirm your cell phone” and sends the code on WhatsApp, from Divoox’s official account, to the number you entered. In the message, tap “Copy code” and paste it in the app. If WhatsApp isn’t available, the code comes by text, and on many phones it shows up above the keyboard.',
      'The code is good for 10 minutes. If it doesn’t arrive on WhatsApp, wait a few seconds and tap “Text it to me instead”: the app tells you how long until you can request it. If you mistyped your number, tap “Wrong number? Change it,” fix it, and we’ll send the code to the new number.',
      'Not getting the code? Tap “Verify with WhatsApp.” WhatsApp opens with your code already typed, addressed to Divoox’s official account: send the message as is, from the same number on your account, and come back to the app. In a few seconds your cell phone is confirmed and the screen moves on by itself. It works the same in the Divoox app, in Divoox Driver and on divoox.com.',
      'If it still doesn’t arrive after a few tries, the same screen shows you how to reach us. You’re never stuck.',
      'Got a new number? You update it yourself, even if you had already confirmed the old one. Open your account menu and go to “Settings”; under “Change mobile number,” enter your new number and your password, and tap “Change number.” We send a code to the new number to confirm it, just like when you created your account. You don’t need the old number on hand, and we let you know about the change by email. It works the same in the Divoox app, in Divoox Driver, in Divoox Merchant and on divoox.com.',
      'Each cell phone number is confirmed on one account only. If your number is already confirmed on another Divoox account, sign in with that account or contact Support.',
      'If you already had a customer or driver account, you don’t need to do anything to keep using it. You can confirm your cell phone anytime from the notice at the top of the app.',
      'If you run a business on Divoox (Divoox Merchant or your panel at divoox.com), you confirm your cell phone and your email before entering your panel, even if your account is older. We use that WhatsApp number to alert you instantly about every new order, and your receipts and important business updates go to that email. It takes less than a minute.',
      'We will never ask you for that code by phone, chat or email. Don’t share it with anyone.',
    ],
    capturas: [
      foto(
        'codigo',
        'en',
        'The Confirm your cell phone screen saying the code was sent on WhatsApp to the number ending in 0142, the box for the 6-digit code, the Confirm button, and the countdown to get it by text.',
        'We send you the code on WhatsApp: copy it from the message and paste it here.',
      ),
      foto(
        'sms',
        'en',
        'The same screen after tapping Text it to me instead: it now says the code was texted to the number ending in 0142.',
        'Didn’t get it on WhatsApp? Get it by text.',
      ),
      foto(
        'cambiar',
        'en',
        'The same screen with the form to change the number: the phone’s country, the number box, and the Save and send the code button.',
        'Wrong number? Change it right there.',
      ),
      foto(
        'listo',
        'en',
        'The Your cell phone is confirmed screen with a green check mark and the Continue button.',
        'Done: your cell phone is confirmed.',
      ),
      foto(
        'franja',
        'en',
        'The app with a strip at the top that says Confirm your cell phone to protect your account, with a Confirm button and an X to close it.',
        'If your account is older, you only see this notice, and you can close it.',
      ),
      foto(
        'ajustes',
        'en',
        'The Change mobile number card in Settings: today’s number with the Mobile confirmed badge, the New number box, the password box, and the Change number button.',
        'Got a new number? In Settings, enter it along with your password.',
      ),
      foto(
        'nuevo',
        'en',
        'The Confirm your cell phone screen after the change: the 6-digit code was sent to the new number, ending in 0142.',
        'We send the code to the new number to confirm it.',
      ),
    ],
    preguntas: [
      'Why do I get a code on WhatsApp or by text when I create my account?',
      'What do I do if the code doesn’t arrive?',
      'How do I confirm my cell phone with WhatsApp?',
      'How do I change the number if I typed it wrong?',
      'How do I change my cell phone number after I already confirmed it?',
      'Do I have to confirm my cell phone if I already had an account?',
    ],
    pasos: [
      'Create your account in the Divoox app or in Divoox Driver with your cell phone number.',
      'On “Confirm your cell phone,” open the Divoox message on WhatsApp with your 6-digit code.',
      'Tap “Copy code” and paste it in the app, or type it. It confirms on its own once all 6 digits are in.',
      'If it doesn’t arrive, tap “Verify with WhatsApp” and send the message as is, or “Text it to me instead” when the app lets you, or change the number if it was wrong.',
      'When you see “Your cell phone is confirmed,” tap “Continue” and keep using the app.',
      'If you get a new number later: your account menu, “Settings,” “Change mobile number.” Enter the new number and your password, and confirm it with the code you receive.',
    ],
    nota: 'Divoox never asks for the code by phone or chat. If someone asks you for it, don’t give it to them.',
  },
};
