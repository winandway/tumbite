import { MENSAJE_EQUIPO_DE_ZONA } from '@tumbite/compartido';
/**
 * C-LINEAS-TAXI (19 nov 2026): los mensajes de las líneas de taxi y mototaxi en inglés. Se suman a
 * MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_LINEAS: [string, string][] = [
  // C-MODELO-GERENTE-ZONA
  [MENSAJE_EQUIPO_DE_ZONA.es, MENSAJE_EQUIPO_DE_ZONA.en],
  // C-SOCIO-FLOTA
  ['Esta cuenta no tiene una flota.', 'This account doesn’t have a fleet.'],
  // C-FLOTA-REGIMEN
  [
    'Ese conductor no existe o su cuenta no está activa.',
    'That driver doesn’t exist or their account isn’t active.',
  ],
  ['Ya está en esta flota.', 'Already in this fleet.'],
  ['Escribe la fecha de inicio como año-mes-día.', 'Enter the start date as year-month-day.'],
  ['Ese conductor no está en esta flota.', 'That driver isn’t in this fleet.'],
  ['No pudimos crear el código. Intenta de nuevo.', 'We couldn’t create the code. Try again.'],
  ['Ese Socio de Flota ya no existe.', 'That Fleet Partner no longer exists.'],
  [
    'No encontramos esa cuenta. Tiene que estar registrada en Divoox con ese correo o celular.',
    'We couldn’t find that account. It must be registered in Divoox with that email or cell phone.',
  ],
  ['Ya estás en la flota de otro socio.', 'You’re already in another partner’s fleet.'],
  [
    'Ese líder ya tiene otra invitación pendiente. Anúlala antes.',
    'That leader already has another pending invitation. Cancel it first.',
  ],
  [
    'Escribe el nombre y el celular completo (con el código del país) del segundo contacto de emergencia.',
    'Enter the name and full cell phone number (with the country code) of the second emergency contact.',
  ],
  ['Elige taxi, mototaxi o los dos.', 'Choose taxi, mototaxi or both.'],
  ['Elige una ciudad de la lista.', 'Choose a city from the list.'],
  [
    'Escribe el celular completo del líder, con el código del país.',
    'Enter the leader’s full cell phone number, with the country code.',
  ],
  [
    'Estamos recibiendo muchas solicitudes. Vuelve a intentar en unas horas.',
    'We are receiving a lot of requests. Please try again in a few hours.',
  ],
  ['Esa solicitud ya no está pendiente.', 'That request is no longer pending.'],
  ['Ese equipo no está disponible.', 'That team is not available.'],
  ['Tú diriges este equipo.', 'You lead this team.'],
  [
    'Ya estás en un equipo. Escríbenos a soporte si necesitas cambiarte.',
    'You are already on a team. Contact support if you need to switch.',
  ],
  ['Esta pantalla es del Gerente de Zona.', 'This screen is for the Zone Manager.'],
  ['Ese conductor ya está en otro equipo.', 'That driver is already on another team.'],
  ['El líder no puede sacarse a sí mismo.', 'The leader can’t remove themselves.'],
  ['Ese conductor no está en tu línea.', 'That driver is not in your line.'],
  ['Ese conductor no existe.', 'That driver does not exist.'],
  ['Esa línea no existe.', 'That line does not exist.'],
  ['Ese conductor es el líder de esa línea.', 'That driver is the leader of that line.'],
  ['Elige tu línea de la lista.', 'Choose your line from the list.'],
  ['Escribe el celular completo.', 'Enter the full cell phone number.'],
  ['Escribe el nombre de la línea.', 'Enter the name of the line.'],
  ['Elige tu ciudad.', 'Choose your city.'],
  ['Cuéntanos cuántos conductores tienes.', 'Tell us how many drivers you have.'],
  ['Escribe el nombre del líder.', 'Enter the leader’s name.'],
  ['Escribe el nombre del segundo contacto.', 'Enter the second contact’s name.'],
  [
    'Aquí va el nombre de la persona, no su celular.',
    'This is for the person’s name, not their cell phone.',
  ],
  [
    'Aquí va el nombre de la línea, no un celular.',
    'This is for the line’s name, not a cell phone.',
  ],
];
