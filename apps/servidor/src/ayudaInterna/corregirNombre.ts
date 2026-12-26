import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CORREGIR-NOMBRE (26 dic 2026, Richard por Gerencia) — todos los países. «Corregir nombre» en la ficha
 * de verificación. Ayuda INTERNA (nunca va a Docs públicos: es una herramienta del equipo).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), tomadas en el
 * sitio de pruebas con `scripts/docs/capturas-corregir-nombre.mjs`, con datos de ejemplo.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `corregir-nombre-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const corregirNombreAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'fix-account-name',
    titulo: 'Corregir el nombre de una cuenta',
    resumen:
      'Cuando alguien escribió mal su nombre al registrarse (una letra cambiada, un apellido que falta), se corrige desde su ficha de verificación con el botón «Corregir nombre», junto al nombre. Pide un motivo, queda anotado quién lo cambió y la persona recibe un aviso.',
    explicacion: [
      'Dónde está: en Verificaciones, al abrir la ficha de una persona, junto a su nombre está el botón «Corregir nombre». Sirve para conductores, comercios y clientes, en todos los países.',
      'Para qué sirve: el nombre de la cuenta tiene que ser el de su documento. Si la persona lo escribió con un error, la comprobación automática dice que el nombre no cuadra y la verificación se queda esperando. Las apps de conductor y de cliente no tienen una pantalla para que la persona cambie su nombre: lo corrige el equipo, mirando el documento.',
      'El formulario trae el nombre que la cuenta tiene ahora. Corrígelo como está en el documento: nombre y apellido, solo letras. Debajo dice lo que la comprobación automática leyó en el documento, para comparar. El motivo es obligatorio y corto: qué estaba mal escrito.',
      'Antes de guardar, el formulario repite el cambio: «Vas a cambiar el nombre de … a …». El botón dice el nombre nuevo. Si no es lo que querías, toca «Volver».',
      'Al guardar pasan cuatro cosas a la vez. El nombre cambia en la cuenta. Queda anotado quién lo cambió, el nombre de antes, el nuevo y el motivo; se ve en «Cambios del nombre», en el mismo formulario. La persona recibe un aviso en su app: «Corregimos tu nombre». Y el nombre se vuelve a comparar con el documento: la ficha te dice si ya cuadra. Si es un conductor que espera su verificación, la comprobación automática lo mira otra vez con el nombre nuevo.',
      'Con la identidad ya aprobada, el nombre nuevo tiene que ser el que se leyó en su documento. Si no lo es, el panel no lo cambia y dice por qué. Es por seguridad: así nadie le pone a un conductor aprobado el nombre de otra persona. Si está aprobado y no hay lectura de su documento, lo corrige solo el equipo de Divoox, mirando la foto del documento.',
      'A una misma cuenta se le corrige el nombre como mucho cinco veces al día. No cambia su correo, su celular, su contraseña ni su sesión.',
      'Quién lo puede usar: las personas del equipo que deciden verificaciones, en las cuentas de su zona de trabajo. Un Gerente de Zona solo lo ve si en «Permisos de gerentes» tiene encendido «Corregir el nombre de un conductor de su ciudad». Ese permiso nace apagado, solo sirve junto con «Revisar las verificaciones de su ciudad» y solo le deja corregir a conductores de su ciudad.',
    ],
    capturas: [
      cap(
        'boton',
        'es',
        'La cabecera de la ficha de verificación de un conductor de El Vigía: su nombre con una letra cambiada y, al lado, el botón Corregir nombre.',
        'El botón está junto al nombre, arriba de la ficha.',
      ),
      cap(
        'formulario',
        'es',
        'El formulario Corregir nombre abierto: la casilla Nombre y apellido con el nombre corregido y el motivo escrito.',
        'Escribe el nombre como está en el documento y el motivo.',
      ),
      cap(
        'confirmar',
        'es',
        'El paso de confirmación: «Vas a cambiar el nombre de … a …» y el botón que repite el nombre nuevo.',
        'Revisa el cambio antes de guardar.',
      ),
      cap(
        'listo',
        'es',
        'La ficha después del cambio: el nombre corregido en la cabecera y el aviso «Listo. Ahora se llama…».',
        'El nombre nuevo se ve al momento, con su aviso.',
      ),
    ],
    preguntas: [
      '¿Cómo corrijo el nombre de un conductor que lo escribió mal?',
      '¿Por qué la comprobación automática dice que el nombre no cuadra?',
      '¿Puede un Gerente de Zona corregir un nombre?',
      '¿La persona se entera de que le cambiaron el nombre?',
    ],
    pasos: [
      'Abre Verificaciones y entra a la ficha de la persona.',
      'Mira su documento y compara el nombre.',
      'Toca «Corregir nombre», junto al nombre.',
      'Escribe el nombre como está en el documento y el motivo. Toca «Revisar el cambio».',
      'Lee la confirmación y toca «Sí, corregir el nombre a …».',
      'Revisa el aviso: dice si el nombre ya cuadra con el documento. Después decide la verificación como siempre.',
    ],
    nota: 'Corrige solo errores de escritura. Si el documento es de otra persona, no cambies el nombre: rechaza la verificación.',
  },
  en: {
    id: 'fix-account-name',
    titulo: 'Fix the name on an account',
    resumen:
      'When someone typed their name wrong at sign-up (a swapped letter, a missing surname), fix it from their verification file with the “Fix name” button next to the name. It asks for a reason, logs who changed it, and the person gets a notice.',
    explicacion: [
      'Where it is: in Verifications, open a person’s file; the “Fix name” button is next to their name. It works for drivers, merchants and customers, in every country.',
      'What it is for: the account name has to match their document. If the person typed it with a mistake, the automatic check says the name doesn’t match and the verification stays waiting. The driver and customer apps have no screen for people to change their own name: the team fixes it, looking at the document.',
      'The form comes with the name the account has now. Fix it as it appears on the document: first and last name, letters only. Below, it shows what the automatic check read on the document, so you can compare. The reason is required and short: what was typed wrong.',
      'Before saving, the form repeats the change: “You’re about to change the name from … to …”. The button says the new name. If it isn’t what you wanted, tap “Back.”',
      'Saving does four things at once. The name changes on the account. Who changed it, the old name, the new one and the reason are logged; you can see them under “Name changes” in the same form. The person gets a notice in their app: “We fixed your name.” And the name is compared with the document again: the file tells you whether it matches now. For a driver waiting on verification, the automatic check looks again with the new name.',
      'Once the identity is approved, the new name has to be the one read on their document. If it isn’t, the dashboard doesn’t change it and says why. It’s for safety: nobody can give an approved driver someone else’s name. If they are approved and there is no reading of their document, only the Divoox team fixes it, looking at the photo of the document.',
      'An account’s name can be fixed at most five times a day. It doesn’t change their email, phone, password or session.',
      'Who can use it: team members who decide verifications, on accounts in their work area. A Zone Manager only sees it if “Fix the name of a driver in their city” is on for them in “Manager permissions.” That permission starts off, only works together with “Review verifications in their city,” and only lets them fix drivers in their city.',
    ],
    capturas: [
      cap(
        'boton',
        'en',
        'The header of a Novi driver’s verification file: their name with a swapped letter and, next to it, the Fix name button.',
        'The button sits next to the name, at the top of the file.',
      ),
      cap(
        'formulario',
        'en',
        'The Fix name form open: the First and last name field with the corrected name and the reason filled in.',
        'Write the name as it appears on the document, and the reason.',
      ),
      cap(
        'confirmar',
        'en',
        'The confirmation step: “You’re about to change the name from … to …” and the button repeating the new name.',
        'Review the change before saving.',
      ),
      cap(
        'listo',
        'en',
        'The file after the change: the corrected name in the header and the notice “Done. Their name is now….”',
        'The new name shows right away, with its notice.',
      ),
    ],
    preguntas: [
      'How do I fix the name of a driver who typed it wrong?',
      'Why does the automatic check say the name doesn’t match?',
      'Can a Zone Manager fix a name?',
      'Does the person find out their name was changed?',
    ],
    pasos: [
      'Open Verifications and go into the person’s file.',
      'Look at their document and compare the name.',
      'Tap “Fix name,” next to the name.',
      'Write the name as it appears on the document, and the reason. Tap “Review the change.”',
      'Read the confirmation and tap “Yes, fix the name to ….”',
      'Check the notice: it says whether the name now matches the document. Then decide the verification as usual.',
    ],
    nota: 'Only fix typing mistakes. If the document belongs to someone else, don’t change the name: reject the verification.',
  },
};
