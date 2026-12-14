import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CAMBIAR-CLAVE-APPS (14 dic 2026, orden de Richard por Gerencia) — todos los países. La guía pública
 * «Cambiar tu contraseña» (sección «Tu cuenta»), en español e inglés: Divoox Driver, la app de Divoox y
 * Divoox Merchant, con la misma pieza en las tres.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-cambiar-clave.mjs` con las apps web contra
 * el servidor local del recorrido (nombres neutros, correos de ejemplo, sin ciudades) y las deja en
 * `apps/panel/public/docs/recorrido-cambiar-clave-<nombre>-<es|en>.webp`. Nada interno: la contraseña
 * fácil de las cuentas de prueba es del equipo y no va aquí.
 */
export const CAMBIAR_CLAVE_PUBLICADA = true;

export const CAPTURAS_CAMBIAR_CLAVE = ['driver-cuenta', 'hoja', 'listo', 'cliente-cuenta'] as const;
type NombreCaptura = (typeof CAPTURAS_CAMBIAR_CLAVE)[number];

const foto = (nombre: NombreCaptura, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-cambiar-clave-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_CAMBIAR_CLAVE: Record<Idioma, Guia> = {
  es: {
    id: 'change-password',
    titulo: 'Cambiar tu contraseña',
    resumen:
      'Cambia tu contraseña desde la app, cuando quieras: en Divoox Driver, en la app de Divoox y en Divoox Merchant. Solo necesitas la que usas ahora.',
    explicacion: [
      'En Divoox Driver, abre la pestaña Cuenta y toca «Cambiar contraseña», justo arriba de «Ayuda». En la app de Divoox, abre Cuenta y toca «Cambiar contraseña», debajo de «Mis datos». En Divoox Merchant, está en Más, dentro de la configuración de tu cuenta.',
      'Escribe la contraseña que usas ahora y debajo la nueva, de 8 caracteres o más. Toca el ojito de cada casilla para ver lo que escribiste antes de guardarlo.',
      'Toca «Cambiar contraseña». Verás en verde «Listo: tu contraseña nueva ya funciona». Desde ese momento entras con la nueva en todas las apps de Divoox, porque tu cuenta es una sola.',
      'Por tu seguridad, los demás teléfonos y computadoras donde tenías la sesión abierta se cierran: ahí vuelves a entrar con la contraseña nueva. En el teléfono donde la cambiaste sigues adentro.',
      'Si no recuerdas la contraseña de ahora, cierra la sesión y en la pantalla de entrar toca «¿Olvidaste tu contraseña?». Te mandamos un código para poner una nueva.',
    ],
    capturas: [
      foto(
        'driver-cuenta',
        'es',
        'La pestaña Cuenta de Divoox Driver con la fila «Cambiar contraseña» y su detalle «Pon una contraseña nueva para entrar», arriba de «Ayuda».',
        'En Divoox Driver: Cuenta → «Cambiar contraseña».',
      ),
      foto(
        'hoja',
        'es',
        'La hoja «Cambiar contraseña» con las casillas «Contraseña actual» y «Contraseña nueva (8 o más caracteres)», cada una con su ojito, y el botón «Cambiar contraseña».',
        'Escribe la de ahora y la nueva. El ojito te deja ver lo que escribiste.',
      ),
      foto(
        'listo',
        'es',
        'La hoja «Cambiar contraseña» con el aviso en verde «Listo: tu contraseña nueva ya funciona.».',
        'Listo: desde ahora entras con la nueva en todas las apps.',
      ),
      foto(
        'cliente-cuenta',
        'es',
        'La pantalla Cuenta de la app de Divoox con la tarjeta «Cambiar contraseña».',
        'En la app de Divoox: Cuenta → «Cambiar contraseña».',
      ),
    ],
    preguntas: [
      '¿Cómo cambio mi contraseña en Divoox Driver?',
      '¿Cómo cambio mi contraseña en la app de Divoox?',
      '¿Qué hago si no recuerdo mi contraseña actual?',
      '¿Se cierra mi sesión en otros teléfonos al cambiar la contraseña?',
    ],
    pasos: [
      'Abre Cuenta (en Divoox Merchant, Más).',
      'Toca «Cambiar contraseña».',
      'Escribe tu contraseña actual y la nueva, de 8 caracteres o más.',
      'Toca «Cambiar contraseña» y espera el aviso en verde.',
    ],
    nota: 'Divoox nunca te pide tu contraseña por mensaje, por correo ni por teléfono.',
  },
  en: {
    id: 'change-password',
    titulo: 'Change your password',
    resumen:
      'Change your password from the app whenever you want: in Divoox Driver, the Divoox app and Divoox Merchant. All you need is the one you use now.',
    explicacion: [
      'In Divoox Driver, open the Account tab and tap “Change password,” right above “Help.” In the Divoox app, open Account and tap “Change password,” under “My details.” In Divoox Merchant, it’s under More, in your account settings.',
      'Type the password you use now and, below it, the new one, with 8 or more characters. Tap the eye icon in each box to see what you typed before you save it.',
      'Tap “Change password.” You’ll see “Done: your new password works now.” in green. From then on you sign in with the new one in every Divoox app, because you have one account.',
      'To keep your account safe, any other phones and computers where you were signed in are signed out: sign in there again with the new password. On the phone where you changed it, you stay signed in.',
      'If you don’t remember your current password, sign out and tap “Forgot your password?” on the sign-in screen. We’ll send you a code to set a new one.',
    ],
    capturas: [
      foto(
        'driver-cuenta',
        'en',
        'The Account tab in Divoox Driver with the “Change password” row and its detail “Set a new password to sign in,” above “Help.”',
        'In Divoox Driver: Account → “Change password.”',
      ),
      foto(
        'hoja',
        'en',
        'The “Change password” sheet with the “Current password” and “New password (8 or more characters)” boxes, each with its eye icon, and the “Change password” button.',
        'Type your current and new password. The eye icon lets you see what you typed.',
      ),
      foto(
        'listo',
        'en',
        'The “Change password” sheet with the green message “Done: your new password works now.”',
        'Done: from now on you sign in with the new one in every app.',
      ),
      foto(
        'cliente-cuenta',
        'en',
        'The Account screen in the Divoox app with the “Change password” card.',
        'In the Divoox app: Account → “Change password.”',
      ),
    ],
    preguntas: [
      'How do I change my password in Divoox Driver?',
      'How do I change my password in the Divoox app?',
      'What if I don’t remember my current password?',
      'Am I signed out on other phones when I change my password?',
    ],
    pasos: [
      'Open Account (in Divoox Merchant, More).',
      'Tap “Change password.”',
      'Type your current password and the new one, with 8 or more characters.',
      'Tap “Change password” and wait for the green message.',
    ],
    nota: 'Divoox never asks for your password by message, email or phone.',
  },
};
