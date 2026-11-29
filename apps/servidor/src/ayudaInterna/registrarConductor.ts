import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-ALTA-EQUIPO (29 nov 2026, prueba piloto, prioridad uno de Richard) — todos los países. El equipo
 * registra al conductor desde el panel con lo que la persona mandó por WhatsApp, y la cuenta queda
 * aprobada en un solo paso. Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `alta-equipo-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const registrarConductor: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'register-driver-team',
    titulo: 'Registrar un conductor desde el panel',
    resumen:
      'Si una persona no logra crear su cuenta en Driver, la registras tú con lo que te mande por WhatsApp: sus datos, sus fotos y las de su moto. Al terminar, la cuenta queda aprobada y lista para trabajar, y le llega un WhatsApp para entrar con su celular.',
    explicacion: [
      'El botón «Registrar conductor» está arriba de la lista de Repartidores. Lo ve quien puede decidir Verificaciones. Un gerente de ciudad solo registra en sus ciudades.',
      'Pídele por WhatsApp: nombre y apellido como en la cédula, celular, fecha de nacimiento, número de cédula, marca, color, año y placa de la moto. Y estas fotos: la cédula de frente, su cara, la moto de frente, la placa y el título o carnet de circulación. La cédula por detrás y el seguro son opcionales. En una ciudad con «Modo piloto» encendido (Sistema → Ciudades), el título también es opcional: lo sube dentro de su plazo de papeles.',
      'El correo es opcional. Si no tiene, déjalo vacío: su cuenta queda con su celular.',
      'Marca la casilla solo si la persona aceptó por WhatsApp los términos de Divoox, que la registremos con esos datos y recibir mensajes. Sin la casilla no se crea nada.',
      'Lo que escribes se guarda solo en ese navegador, por si se cierra la pestaña. Las fotos se vuelven a elegir.',
      'Al tocar «Registrar y aprobar» se crea la cuenta, se aprueban su identidad y su moto con las mismas piezas de Verificaciones, y queda en el registro quién la registró. Si falta algo, la pantalla dice qué. Si el celular ya tiene cuenta, no se crea otra: sale el botón «Abrir esa cuenta».',
      'Al terminar ves la luz de la cuenta: verde si ya puede recibir carreras, o lo que le falta. Si su WhatsApp salió solo, lo dice. Si no, toca «Mandarle el aviso por WhatsApp» y se abre tu WhatsApp con el mensaje listo.',
      'Cómo entra el conductor: abre Divoox Driver y toca «¿Olvidaste tu contraseña?». Escribe su celular, pone el código que le llega por WhatsApp y crea su contraseña. La pantalla le muestra el correo de su cuenta, que sale de su celular, con un botón para copiarlo. En Driver escribe ese correo y la contraseña nueva. Cuando salga la versión de Driver con «Entrar con mi celular», le bastará el código.',
    ],
    capturas: [
      cap(
        'formulario',
        'es',
        'El formulario Registrar conductor del panel con los datos de la persona, los de la moto, las casillas de fotos y la casilla del consentimiento.',
        'Escribe lo que te mandó por WhatsApp y sube sus fotos.',
      ),
      cap(
        'listo',
        'es',
        'La pantalla Cuenta creada y aprobada con el ID del conductor, la luz de la cuenta en verde y los botones para mandarle el aviso por WhatsApp y ver su ficha.',
        'La cuenta queda aprobada y lista; el aviso sale solo o desde tu WhatsApp.',
      ),
      cap(
        'entrar-driver',
        'es',
        'La página de crear la contraseña nueva terminada, con el recuadro Para entrar en Divoox Driver que muestra el correo de la cuenta y el botón Copiar.',
        'Lo que ve el conductor al crear su contraseña: con qué entrar en Driver.',
      ),
    ],
    preguntas: [
      '¿Cómo registro a un conductor que no pudo crear su cuenta?',
      '¿Qué le pido por WhatsApp para registrarlo?',
      '¿Cómo entra a Driver alguien sin correo?',
    ],
    pasos: [
      'Ve a Repartidores y toca «Registrar conductor».',
      'Escribe sus datos y los de la moto, y elige su ciudad.',
      'Sube cada foto con «Elegir foto» o «Tomar foto».',
      'Marca la casilla si aceptó por WhatsApp, y toca «Registrar y aprobar».',
      'Mira la luz. Si su WhatsApp no salió solo, toca «Mandarle el aviso por WhatsApp».',
    ],
    nota: 'Nunca registres a alguien sin su permiso por escrito en WhatsApp: la casilla lo deja anotado a tu nombre.',
  },
  en: {
    id: 'register-driver-team',
    titulo: 'Register a driver from the panel',
    resumen:
      'If someone can’t create their account in Driver, you register them with what they send you on WhatsApp: their details, their photos and their motorcycle’s. When you finish, the account is approved and ready to work, and they get a WhatsApp message to sign in with their phone.',
    explicacion: [
      'The “Register driver” button sits at the top of the Drivers list. People who can decide Verifications see it. A city manager can only register in their own cities.',
      'Ask them on WhatsApp for: first and last name as on their ID, cell phone, date of birth, ID number, and the motorcycle’s make, color, year and plate. And these photos: the front of the ID, their face, the motorcycle from the front, the plate and the title or registration card. The back of the ID and the insurance are optional. In a city with «Pilot mode» on (System → Cities), the title is optional too: they upload it within their document deadline.',
      'Email is optional. If they have none, leave it empty: their account goes with their phone.',
      'Check the box only if the person accepted on WhatsApp the Divoox terms, being registered with those details and getting messages. Without the box, nothing is created.',
      'What you type is saved in that browser, in case the tab closes. Photos are chosen again.',
      'Tapping “Register and approve” creates the account and approves their identity and motorcycle with the same pieces as Verifications, and the log keeps who registered them. If something is missing, the screen says what. If the phone already has an account, no new one is created: you get the “Open that account” button.',
      'When you finish you see the account light: green if they can receive trips, or what they still need. If their WhatsApp went out on its own, it says so. If not, tap “Send the message on WhatsApp” and your WhatsApp opens with the message ready.',
      'How the driver signs in: they open Divoox Driver and tap “Forgot your password?”. They enter their phone, type the code they get on WhatsApp and create their password. The screen shows their account email, which comes from their phone, with a button to copy it. In Driver they type that email and the new password. When the Driver version with “Sign in with my phone” comes out, the code will be enough.',
    ],
    capturas: [
      cap(
        'formulario',
        'en',
        'The Register driver form in the panel with the person’s details, the motorcycle’s, the photo slots and the consent box.',
        'Enter what they sent you on WhatsApp and upload their photos.',
      ),
      cap(
        'listo',
        'en',
        'The Account created and approved screen with the driver ID, the account light in green and the buttons to send the WhatsApp message and open their profile.',
        'The account is approved and ready; the message goes out on its own or from your WhatsApp.',
      ),
      cap(
        'entrar-driver',
        'en',
        'The finished new password page, with the To sign in to Divoox Driver box showing the account email and the Copy button.',
        'What the driver sees after creating their password: what to sign in to Driver with.',
      ),
    ],
    preguntas: [
      'How do I register a driver who couldn’t create their account?',
      'What do I ask them for on WhatsApp to register them?',
      'How does someone with no email sign in to Driver?',
    ],
    pasos: [
      'Go to Drivers and tap “Register driver”.',
      'Enter their details and the motorcycle’s, and choose their city.',
      'Upload each photo with “Choose photo” or “Take photo”.',
      'Check the box if they agreed on WhatsApp, and tap “Register and approve”.',
      'Check the light. If their WhatsApp didn’t go out on its own, tap “Send the message on WhatsApp”.',
    ],
    nota: 'Never register someone without their written permission on WhatsApp: the box logs it under your name.',
  },
};
