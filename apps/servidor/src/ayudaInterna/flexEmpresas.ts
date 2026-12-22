import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-FLEX-ALTA-POR-EQUIPO (21 dic 2026) — todos los países. «Empresas Flex» del superadmin: crear la
 * cuenta de Divoox Flex de una empresa (por ejemplo, una importadora que imprime nuestras etiquetas
 * en otro país) y entregársela a su dueño con una invitación por correo. Ayuda INTERNA (no va a Docs).
 * El párrafo 2 de la explicación lo abre el «?» de la ficha de la empresa: no cambiar su lugar.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `empresas-flex-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const flexEmpresas: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'create-flex-business-account',
    titulo: 'Crear la cuenta Flex de una empresa y entregársela a su dueño',
    resumen:
      'Desde «Empresas Flex» el equipo crea la cuenta de Divoox Flex de una empresa, con su primer centro, y le manda al dueño una invitación por correo. El dueño crea su clave con ese enlace y acepta la propiedad. No hace falta código por SMS.',
    explicacion: [
      'Dónde está: en el menú, grupo Personas, «Empresas Flex». Arriba está la lista de empresas, con su ciudad, su dueño y si la invitación sigue pendiente. Cada empresa abre su ficha con el botón «Abrir la ficha de…».',
      'Qué se llena para crearla: el nombre de la empresa, el país y la moneda, los datos fiscales (opcionales), el nombre y el teléfono de quien la representa, el primer centro (donde llega la mercancía: nombre, dirección con sugerencias y ciudad), y el nombre y el correo del dueño, con el idioma de su correo. La empresa nace sin nadie del equipo adentro: es del dueño en cuanto acepta.',
      'La invitación del dueño: le llega un correo con un enlace que vale siete días y sirve una sola vez. Al abrirlo ve qué empresa le entregan y crea su cuenta con su correo ya escrito (o entra, si ya tiene una). Al tocar «Aceptar la propiedad» queda como dueño y su correo queda confirmado: por eso un dueño de otro país, como China, no necesita recibir un SMS. Si el enlace venció o no le llegó, en la ficha está «Mandar de nuevo la invitación a…», que manda uno nuevo a la misma persona y anula el anterior. «Revocar la invitación a…» la anula sin mandar otra.',
      'Pasar la propiedad: en la ficha, «Pasar la propiedad de…» invita a otra persona como dueño. El dueño de hoy sigue igual hasta que la otra persona acepte; después queda como operaciones. El propio dueño también puede pasarla desde su panel.',
      'Lo que queda escrito: cada creación, invitación, reenvío y revocación queda en el historial de la ficha y en el registro del equipo, con quién lo hizo.',
      'Quién puede: ver, quien tiene permiso de ver comercios; crear y cambiar, quien tiene permiso de editarlos.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La pantalla «Empresas Flex» con la lista de empresas, cada una en su tarjeta con su ciudad y su dueño, y el formulario «Nueva empresa» debajo.',
        'Cada empresa en su tarjeta, con su ciudad y su dueño.',
      ),
      cap(
        'ficha',
        'es',
        'La ficha de una empresa con la invitación del dueño pendiente y los botones «Mandar de nuevo la invitación a…» y «Revocar la invitación a…».',
        'La invitación pendiente se manda de nuevo o se revoca desde la ficha.',
      ),
      cap(
        'dueno',
        'es',
        'La página que abre el dueño desde el correo: dice qué empresa le entrega Divoox y le deja crear su cuenta con su correo ya escrito.',
        'Lo que ve el dueño al abrir el enlace de su correo.',
      ),
    ],
    preguntas: [
      '¿Cómo le creo la cuenta de Divoox Flex a una empresa?',
      '¿Cómo le entrego la cuenta Flex a su dueño?',
      'El dueño no recibió la invitación, ¿qué hago?',
      '¿Cómo cambio el dueño de una empresa Flex?',
      '¿Un dueño en China necesita código por SMS?',
    ],
    pasos: [
      'Abre «Empresas Flex» en el grupo Personas.',
      'Baja a «Nueva empresa» y llena la empresa, su país y su moneda, quien la representa y el primer centro.',
      'Escribe el correo de la empresa (avisos y soporte). En «El dueño de la cuenta», si ya tiene cuenta en Divoox, búscala por su correo, su celular o su nombre y toca «Elegir a …»: la invitación le llega al correo de su cuenta y la acepta con su sesión de siempre. Si no tiene cuenta, toca «Invitar por correo» y escribe su nombre y su correo. Elige el idioma del correo.',
      'Toca «Crear … y mandar la invitación». Se abre la ficha con la invitación pendiente.',
      'Avísale al dueño que busque el correo de Divoox (también en correo no deseado). Si no le llega, toca «Mandar de nuevo la invitación a…».',
      'Cuando acepte, la ficha lo muestra como dueño y la invitación desaparece.',
    ],
    nota: 'Nunca crees la cuenta con tu propio correo como dueño: la empresa es del cliente. El correo de la empresa nunca sirve para entrar ni para recuperar la clave del dueño.',
  },
  en: {
    id: 'create-flex-business-account',
    titulo: 'Create a business’s Flex account and hand it to its owner',
    resumen:
      'From “Flex businesses” the team creates a business’s Divoox Flex account, with its first hub, and emails the owner an invitation. The owner sets a password with that link and accepts ownership. No text-message code needed.',
    explicacion: [
      'Where it is: in the menu, People group, “Flex businesses.” At the top is the list of businesses, with their city, their owner and whether the invitation is still pending. Each business opens its file with the “Open …’s file” button.',
      'What you fill in to create one: the business name, country and currency, tax details (optional), the name and phone of whoever represents it, the first hub (where the goods arrive: name, address with suggestions and city), and the owner’s name and email, with the language for their email. The business starts with nobody from the team inside: it belongs to the owner as soon as they accept.',
      'The owner invitation: they get an email with a link that lasts seven days and works once. When they open it they see which business is being handed to them and create their account with their email already filled in (or sign in if they have one). When they tap “Accept ownership” they become the owner and their email is confirmed: that’s why an owner in another country, such as China, doesn’t need a text message. If the link expired or never arrived, the page has “Send the invitation to … again,” which sends a new one to the same person and cancels the old one. “Revoke …’s invitation” cancels it without sending another.',
      'Transferring ownership: on the business page, “Transfer ownership of …” invites someone else as owner. Today’s owner stays the same until the other person accepts; afterwards they become operations. The owner can also do this from their own panel.',
      'What gets recorded: every creation, invitation, resend and revocation shows in the page’s history and in the team log, with who did it.',
      'Who can: viewing needs permission to view merchants; creating and changing needs permission to edit them.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The “Flex businesses” screen with the list of businesses, each on its own card with its city and owner, and the “New business” form below.',
        'Each business on its card, with its city and owner.',
      ),
      cap(
        'ficha',
        'en',
        'A business page with the owner invitation pending and the “Send the invitation to … again” and “Revoke …’s invitation” buttons.',
        'A pending invitation is resent or revoked from the page.',
      ),
      cap(
        'dueno',
        'en',
        'The page the owner opens from the email: it says which business Divoox is handing over and lets them create their account with their email filled in.',
        'What the owner sees when opening the link in their email.',
      ),
    ],
    preguntas: [
      'How do I create a Divoox Flex account for a business?',
      'How do I hand a Flex account to its owner?',
      'The owner didn’t get the invitation. What do I do?',
      'How do I change the owner of a Flex business?',
      'Does an owner in China need a text-message code?',
    ],
    pasos: [
      'Open “Flex businesses” in the People group.',
      'Scroll to “New business” and fill in the business, its country and currency, who represents it and the first hub.',
      'Type the business email (notices and support). Under “Account owner,” if they already have a Divoox account, find it by email, phone or name and tap “Choose …”: the invitation goes to the email on their account and they accept it with their usual sign-in. If they don’t have an account, tap “Invite by email” and type their name and email. Choose the email language.',
      'Tap “Create … and send the invitation.” Its page opens with the invitation pending.',
      'Tell the owner to look for the Divoox email (spam too). If it doesn’t arrive, tap “Send the invitation to … again.”',
      'Once they accept, the page shows them as owner and the invitation is gone.',
    ],
    nota: 'Never create the account with your own email as owner: the business belongs to the customer. The business email never signs in or resets the owner’s password.',
  },
};
