import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CLAVE-FACIL-PRUEBA (14 dic 2026, orden de Richard por Gerencia) — todos los países. «Poner
 * contraseña fácil» en la ficha de una cuenta de prueba. Ayuda INTERNA (nunca va a Docs públicos). Las
 * capturas las saca scripts/recorrido/capturas-cambiar-clave.mjs, fuera del repositorio.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `clave-facil-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const claveFacilAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'easy-test-password',
    titulo: 'Poner una contraseña fácil a una cuenta de prueba',
    resumen:
      'En la ficha de una cuenta de prueba, «Poner contraseña fácil» le pone una contraseña corta y fácil de escribir en un teléfono, como «sol-moto-47». Nunca funciona con una cuenta real.',
    explicacion: [
      'Para qué sirve: las cuentas de prueba se usan en teléfonos de demostración, donde no hay forma de copiar y pegar. Una contraseña de tres partes, en minúsculas, sin tildes ni símbolos, se escribe a mano sin equivocarse.',
      'Dónde está: en la ficha de la persona, botón de los tres puntos («Más acciones de la cuenta»). La opción solo aparece si la cuenta tiene la etiqueta «Prueba».',
      'Qué pasa al tocarla: el panel pregunta si estás seguro. Al aceptar, la contraseña de antes deja de servir y se cierran las sesiones abiertas de esa cuenta en todos los teléfonos.',
      'La contraseña nueva se ve una sola vez, grande, debajo de los datos de la cuenta, con «Anótala ahora: no se vuelve a mostrar». Guárdala donde el equipo guarda las cuentas de prueba y toca «Ya la anoté». Si se pierde, se pone otra.',
      'Queda registrado: la auditoría guarda quién la cambió, a qué cuenta y cuándo. La contraseña no se guarda en ningún lado.',
      'Nunca con una cuenta real: si la cuenta no tiene la marca de prueba, si es una cuenta de revisión de las tiendas o si es una cuenta del equipo, el servidor se niega y no cambia nada.',
    ],
    capturas: [
      cap(
        'menu',
        'es',
        'La ficha de una cuenta de prueba con los tres puntos abiertos y la opción «Poner contraseña fácil».',
        'Tres puntos → «Poner contraseña fácil». Solo sale en cuentas de prueba.',
      ),
      cap(
        'mostrada',
        'es',
        'La tarjeta «Contraseña nueva» con el correo de la cuenta, la contraseña grande de tres partes y el botón «Ya la anoté».',
        'Se ve una sola vez: anótala antes de cerrar.',
      ),
    ],
    preguntas: [
      '¿Cómo le pongo una contraseña fácil a una cuenta de prueba?',
      '¿Por qué no me sale «Poner contraseña fácil»?',
      '¿Dónde veo quién cambió la contraseña de una cuenta de prueba?',
    ],
    pasos: [
      'Abre la ficha de la cuenta de prueba.',
      'Toca los tres puntos y luego «Poner contraseña fácil».',
      'Acepta la pregunta.',
      'Anota la contraseña que aparece y toca «Ya la anoté».',
    ],
    nota: 'Si la opción no aparece, la cuenta no está marcada como prueba. Márcala primero con «Marcar como prueba», solo si de verdad es una cuenta del equipo para probar.',
  },
  en: {
    id: 'easy-test-password',
    titulo: 'Set an easy password on a test account',
    resumen:
      'On a test account’s profile, “Set easy password” gives it a short password that’s easy to type on a phone, like “sol-moto-47.” It never works on a real account.',
    explicacion: [
      'What it’s for: test accounts are used on demo phones, where there’s no way to copy and paste. A three-part password, in lowercase, with no accents or symbols, is easy to type by hand.',
      'Where it is: on the person’s profile, the three-dot button (“More account actions”). The option only shows up if the account has the “Test” tag.',
      'What happens when you tap it: the panel asks if you’re sure. When you accept, the old password stops working and the account’s open sessions are signed out on every phone.',
      'The new password is shown only once, in large type, below the account details, with “Write it down now: it won’t be shown again.” Save it where the team keeps the test accounts and tap “I wrote it down.” If it gets lost, set another one.',
      'It’s logged: the audit log keeps who changed it, on which account and when. The password itself isn’t stored anywhere.',
      'Never on a real account: if the account doesn’t have the test mark, if it’s a store review account or if it’s a team account, the server refuses and changes nothing.',
    ],
    capturas: [
      cap(
        'menu',
        'en',
        'A test account’s profile with the three-dot menu open and the “Set easy password” option.',
        'Three dots → “Set easy password.” It only shows up on test accounts.',
      ),
      cap(
        'mostrada',
        'en',
        'The “New password” card with the account’s email, the large three-part password and the “I wrote it down” button.',
        'It’s shown only once: write it down before you close it.',
      ),
    ],
    preguntas: [
      'How do I set an easy password on a test account?',
      'Why don’t I see “Set easy password”?',
      'Where do I see who changed a test account’s password?',
    ],
    pasos: [
      'Open the test account’s profile.',
      'Tap the three dots, then “Set easy password.”',
      'Accept the question.',
      'Write down the password that appears and tap “I wrote it down.”',
    ],
    nota: 'If the option doesn’t show up, the account isn’t marked as a test account. Mark it first with “Mark as test,” only if it really is a team account for testing.',
  },
};
