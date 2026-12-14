import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-RANGO-FUNDADOR (14 dic 2026, Richard por Gerencia) — todos los países. La sección «Conductores
 * fundadores» del superadmin: el tope de fundadores de cada ciudad, cuántos hay, cuántos cupos
 * quedan y quién cambió el tope. Ayuda INTERNA (en Docs públicos solo va lo que ve el conductor).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), tomadas con
 * `scripts/recorrido/capturas-rango-fundador.mjs` contra el servidor local, con datos neutros.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `rango-fundador-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const rangoFundadorAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'founding-drivers',
    titulo: 'Conductores fundadores: el tope de cada ciudad',
    resumen:
      'Los primeros conductores aprobados de cada ciudad reciben el rango permanente de «Conductor fundador», con su número dentro de la ciudad. Aquí ves cuántos hay en cada ciudad, cuántos cupos quedan y cambias el tope.',
    explicacion: [
      'Dónde está: menú, al final, en Sistema y configuración, «Conductores fundadores». Puede mirarla quien tiene permiso de ver la configuración; el tope lo cambia solo el dueño de Divoox.',
      'Quién es fundador: los primeros conductores aprobados de la ciudad, por orden de aprobación (no por orden de registro), hasta llenar el tope. El que se aprueba después es un conductor normal.',
      'Cuenta como aprobado el primer momento en que el equipo aprobó su identidad o su cuenta quedó activa. Las cuentas de prueba, las de Soporte y las del equipo no reciben rango.',
      'Cada fundador lleva su número dentro de su ciudad, por ejemplo «Conductor fundador #27 · Valencia». Lo ve en su perfil de Driver, y el pasajero lo ve en la tarjeta del conductor asignado.',
      'Los topes de fábrica son Valencia 500 y El Vigía 300; las demás ciudades arrancan en 300. Una ciudad que sigue con el de fábrica dice «Por defecto».',
      'Subir el tope da el rango enseguida a los siguientes conductores ya aprobados, en orden. Bajarlo nunca le quita el rango a nadie: si queda por debajo de los que ya lo tienen, la fila lo explica en ámbar y no se dan más hasta que haya cupo.',
      'El rango no se quita nunca, ni aunque la cuenta vuelva a revisión. La base de datos lo impide.',
      'Abajo queda el registro de cada cambio: ciudad, tope de antes y de después, cuántos recibieron el rango con ese cambio, quién lo hizo y cuándo.',
    ],
    capturas: [
      cap(
        'tabla',
        'es',
        'La pantalla Conductores fundadores con una fila por ciudad: fundadores, cupos que quedan y el tope con su botón Guardar.',
        'Una fila por ciudad, con su tope editable.',
      ),
      cap(
        'registro',
        'es',
        'El registro de cambios del tope, con la ciudad, el tope de antes y de después, quién lo cambió y cuándo.',
        'Cada cambio queda guardado con su autor.',
      ),
    ],
    preguntas: [
      '¿Cómo cambio el tope de conductores fundadores de una ciudad?',
      '¿Cuántos conductores fundadores hay en Valencia?',
      '¿Qué pasa si bajo el tope de fundadores?',
      '¿Se le puede quitar el rango de fundador a un conductor?',
      '¿Quién cambió el tope de fundadores?',
    ],
    pasos: [
      'Abre el menú y, en Sistema y configuración, toca «Conductores fundadores».',
      'Busca la ciudad en la tabla.',
      'Escribe el tope nuevo en su casilla y toca «Guardar».',
      'El aviso verde dice cuántos conductores recibieron el rango con ese cambio.',
    ],
    nota: 'El tope de cada ciudad lo decide Richard. Nada se cambia solo.',
  },
  en: {
    id: 'founding-drivers',
    titulo: 'Founding drivers: each city’s limit',
    resumen:
      'The first approved drivers in each city get the permanent “Founding driver” rank, with their number within the city. Here you see how many each city has, how many spots are left, and change the limit.',
    explicacion: [
      'Where it is: menu, at the bottom, under System and settings, “Founding drivers”. Anyone on the team who can view settings can open it; only the owner of Divoox changes the limit.',
      'Who is a founder: the first approved drivers in the city, in order of approval (not sign-up order), until the limit is reached. Drivers approved after that are regular drivers.',
      'Approval counts from the first moment the team approved their identity or their account became active. Test accounts, Support accounts and team accounts never get the rank.',
      'Each founder carries their number within their city, for example “Founding driver #27 · Novi”. They see it on their Driver profile, and riders see it on the assigned driver’s card.',
      'Factory limits are Valencia 500 and El Vigía 300; every other city starts at 300. A city still on its factory limit shows “Default”.',
      'Raising the limit gives the rank right away to the next approved drivers, in order. Lowering it never takes the rank from anyone: if it ends up below the number who already hold it, the row explains it in amber and no more are given until there is room.',
      'The rank is never taken away, even if the account goes back to review. The database prevents it.',
      'Below is the log of every change: city, limit before and after, how many got the rank with that change, who made it and when.',
    ],
    capturas: [
      cap(
        'tabla',
        'en',
        'The Founding drivers screen with one row per city: founders, spots left, and the limit with its Save button.',
        'One row per city, with its editable limit.',
      ),
      cap(
        'registro',
        'en',
        'The limit change log, with the city, the limit before and after, who changed it and when.',
        'Every change is saved with who made it.',
      ),
    ],
    preguntas: [
      'How do I change a city’s founding driver limit?',
      'How many founding drivers does a city have?',
      'What happens if I lower the founder limit?',
      'Can a driver lose the founding driver rank?',
      'Who changed the founder limit?',
    ],
    pasos: [
      'Open the menu and, under System and settings, tap “Founding drivers”.',
      'Find the city in the table.',
      'Type the new limit in its box and tap “Save”.',
      'The green notice says how many drivers got the rank with that change.',
    ],
    nota: 'Each city’s limit is decided by Richard. Nothing changes on its own.',
  },
};
