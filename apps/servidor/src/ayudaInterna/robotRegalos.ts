import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * Paquete C del roadmap (30 nov 2026, orden de Richard por Gerencia) — todos los países. El robot de
 * verificación (C-ROBOT-IDENTIDAD), el regalo de arranque en lote (C-REGALO-ARRANQUE-LOTE), las ciudades
 * que nacen con sus regalos (C-CIUDAD-NACE-CON-REGALOS) y cuánto tardan en registrarse
 * (C-EMBUDO-TIEMPOS). Solo ayuda interna: nunca va a las Docs públicas.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `robot-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const robotIdentidad: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'verification-robot',
    titulo: 'El robot de verificación',
    resumen:
      'Un robot aprueba sola la identidad de un conductor cuando todo está en verde. Se enciende en Verificaciones → Configuración, con un tope por hora y una muestra del día para revisar.',
    explicacion: [
      'Aprueba SOLO lo que está todo en verde, con la misma regla del botón «Aprobar en verde»: lo único por decidir es la identidad, todas sus fotos comprobadas en verde y la cara igual a la del documento. Además, nada de lo leído en su documento contradice lo que escribió.',
      'Nunca aprueba a alguien bloqueado: cuenta desactivada, correo o celular en la lista de bloqueos, o con un regalo en revisión por sospecha. Eso queda para una persona.',
      'Usa lo que ya está guardado: no vuelve a llamar a la inteligencia artificial, así que no gasta. Corre al llegar cada verificación y además cada hora.',
      'Aprueba con su propia cuenta de sistema, «Robot de verificación»: en la lista sale «Aprobada por el robot» y en el registro queda su nombre. Al aprobar hace lo mismo que una persona: el correo, la edad, el requisito de identidad y, si el conductor quedó listo, su activación y su regalo de arranque.',
      'Al conductor le llega un aviso al celular «Tu identidad quedó verificada» y, por WhatsApp, lo que le falta (o «Tu cuenta fue activada» si ya quedó listo), con los mismos permisos y topes de siempre.',
      'Nace apagado. El tope por hora frena si algo raro pasa: lo que no cabe espera a la hora siguiente.',
    ],
    capturas: [
      cap(
        'identidad-config',
        'es',
        'La tarjeta Robot de verificación con el interruptor Encendido, el máximo por hora, el tamaño de la muestra, los números de la última hora y del día y la muestra del día con sus enlaces.',
        'Verificaciones → Configuración: el interruptor, el tope y la muestra del día.',
      ),
      cap(
        'identidad-lista',
        'es',
        'La pestaña Pueden trabajar de Verificaciones con un conductor marcado «Aprobada por el robot».',
        'En la lista, lo que aprobó el robot dice «Aprobada por el robot».',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo el robot que aprueba las identidades?',
      '¿Qué aprueba el robot y qué no?',
      '¿Cómo reviso lo que aprobó el robot?',
    ],
    pasos: [
      'Abre Verificaciones y toca «Configuración».',
      'En «Robot de verificación» marca «Encendido», escribe el máximo por hora y el tamaño de la muestra, y toca «Guardar». Lo que ya estaba en verde se aprueba en ese momento.',
      'Cada día abre «Muestra del día para revisar» y entra a cada ficha con «Ver ficha».',
      'Si alguna no debió pasar, entra a su ficha, toca «Quitar la aprobación», escribe el motivo y apaga el robot hasta revisar qué pasó.',
      'Para ver juntas sus decisiones, en Verificaciones elige «Revisión automática»: «Aprobó sola» o «Marcó dudas».',
    ],
    nota: 'El robot nunca rechaza: lo que no está todo en verde sigue esperando a una persona.',
  },
  en: {
    id: 'verification-robot',
    titulo: 'The verification robot',
    resumen:
      'A robot approves a driver’s identity on its own when everything is green. You turn it on in Verifications → Settings, with an hourly cap and a daily sample to review.',
    explicacion: [
      'It approves ONLY what is fully green, with the same rule as the “Approve in green” button: identity is the only thing left to decide, every photo check is green and the face matches the ID. Also, nothing read on their ID contradicts what they typed.',
      'It never approves someone blocked: a deactivated account, an email or phone on the block list, or a gift under review for suspicion. Those stay for a person.',
      'It uses what is already saved: it doesn’t call the artificial intelligence again, so it doesn’t spend. It runs as each verification arrives and also every hour.',
      'It approves with its own system account, “Verification robot”: the list shows “Approved by the robot” and the log keeps its name. Approving does the same as a person: the email, the age, the identity requirement and, if the driver is ready, their activation and their starter gift.',
      'The driver gets a phone notice “Your identity is verified” and, on WhatsApp, what’s left (or “Your account is active” if they’re ready), with the usual permissions and limits.',
      'It starts turned off. The hourly cap stops it if something odd happens: whatever doesn’t fit waits for the next hour.',
    ],
    capturas: [
      cap(
        'identidad-config',
        'en',
        'The Verification robot card with the On switch, the hourly maximum, the sample size, the last-hour and last-day numbers and today’s sample with its links.',
        'Verifications → Settings: the switch, the cap and today’s sample.',
      ),
      cap(
        'identidad-lista',
        'en',
        'The Can work tab of Verifications with a driver marked “Approved by the robot”.',
        'In the list, what the robot approved says “Approved by the robot”.',
      ),
    ],
    preguntas: [
      'How do I turn on the robot that approves identities?',
      'What does the robot approve and what doesn’t it?',
      'How do I review what the robot approved?',
    ],
    pasos: [
      'Open Verifications and tap “Settings”.',
      'In “Verification robot” check “On”, type the hourly maximum and the sample size, and tap “Save”. Whatever was already green gets approved right then.',
      'Every day open “Today’s sample to review” and go into each profile with “See profile”.',
      'If one shouldn’t have passed, open their profile, tap “Remove approval”, write the reason and turn the robot off until you check what happened.',
      'To see its decisions together, in Verifications choose “Automatic check”: “Approved on its own” or “Flagged doubts”.',
    ],
    nota: 'The robot never rejects: whatever isn’t fully green keeps waiting for a person.',
  },
};

export const regaloArranqueLote: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'starter-gift-batch',
    titulo: 'Dar el regalo de arranque a varios conductores',
    resumen:
      'En Verificaciones marcas varios conductores y les das el regalo de arranque de su ciudad de una vez. Y cada ciudad nueva en dólares nace con sus tres regalos de 5 dólares preparados, pero apagados.',
    explicacion: [
      'Sirve para quien quedó sin su regalo: por ejemplo, una cuenta creada antes de que su ciudad lo encendiera, o un conductor que el equipo quiere ayudar a arrancar.',
      'Cada conductor lo recibe una sola vez en la vida y sale del presupuesto de su ciudad. El tope del día no lo frena: lo decidió una persona y queda en el registro con su nombre.',
      'El resultado dice a cuántos se les dio, cuántos ya lo tenían y cuántos no lo recibieron porque su ciudad no tiene el regalo encendido o se acabó el presupuesto.',
      'Toda ciudad nueva en dólares nace con los tres regalos de 5 dólares preparados pero APAGADOS: el del cliente nuevo, el del conductor nuevo y el del negocio nuevo. Entre los tres caben en el tope de la zona: 100 dólares de presupuesto y 25 al día. Los enciende solo el dueño de Divoox, con su motivo (mira «Tope de los regalos por zona»). Una ciudad en otra moneda nace sin regalos. Editar una ciudad que ya existía no toca sus regalos.',
    ],
    capturas: [
      cap(
        'regalo-lote',
        'es',
        'Verificaciones con el botón «Dar regalo de arranque» y el aviso «Regalo dado a 2 conductores».',
        'Marca a los conductores, toca «Dar regalo de arranque» y mira el resultado.',
      ),
    ],
    preguntas: [
      '¿Cómo le doy el regalo de arranque a varios conductores a la vez?',
      '¿Por qué un conductor no recibió el regalo en lote?',
      '¿Las ciudades nuevas nacen con los regalos de 5 dólares encendidos?',
    ],
    pasos: [
      'Abre Verificaciones (Divoox Driver).',
      'Marca la casilla de cada conductor al que le quieres dar el regalo.',
      'Toca «Dar regalo de arranque» y confirma.',
      'Lee el resultado: a quién se le dio, quién ya lo tenía y quién no lo recibió.',
    ],
  },
  en: {
    id: 'starter-gift-batch',
    titulo: 'Giving the starter gift to several drivers',
    resumen:
      'In Verifications you select several drivers and give them their city’s starter gift at once. And every new city in dollars starts with its three 5-dollar gifts set up, but turned off.',
    explicacion: [
      'Use it for someone who was left without their gift: for example, an account created before their city turned it on, or a driver the team wants to help get started.',
      'Each driver gets it once in a lifetime and it comes out of their city’s budget. The daily cap doesn’t stop it: a person decided it and the log keeps their name.',
      'The result says how many got it, how many already had it and how many didn’t get it because their city has no gift turned on or the budget ran out.',
      'Every new city in dollars starts with its three 5-dollar gifts set up but turned OFF: the new customer’s, the new driver’s and the new business’s. Together they fit the zone limit: 100 dollars of budget and 25 a day. Only the Divoox owner turns them on, with a reason (see “Gift limits by zone”). A city in another currency starts without gifts. Editing a city that already existed doesn’t touch its gifts.',
    ],
    capturas: [
      cap(
        'regalo-lote',
        'en',
        'Verifications with the “Give the starter gift” button and the notice “Gift given to 2 drivers”.',
        'Select the drivers, tap “Give the starter gift” and check the result.',
      ),
    ],
    preguntas: [
      'How do I give the starter gift to several drivers at once?',
      'Why didn’t a driver get the batch gift?',
      'Do new cities start with the 5-dollar gifts turned on?',
    ],
    pasos: [
      'Open Verifications (Divoox Driver).',
      'Check the box of each driver you want to give the gift to.',
      'Tap “Give the starter gift” and confirm.',
      'Read the result: who got it, who already had it and who didn’t get it.',
    ],
  },
};

export const embudoTiempos: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'signup-funnel-times',
    titulo: 'Cuántos empiezan, terminan y cuánto tardan en registrarse',
    resumen:
      'Arriba del Embudo de registro salen cuatro números: cuántos empiezan, cuántos terminan, cuánto tarda la mitad y cuánto tardan nueve de cada diez. Sirve para la app de clientes y para Divoox Driver.',
    explicacion: [
      '«Empiezan» son quienes abrieron la pantalla de registro en el período.',
      '«Terminan» son las cuentas reales del período que confirmaron su celular (clientes) o enviaron sus papeles (conductores). Las cuentas de prueba no cuentan.',
      '«Tardan» se mide desde que se creó la cuenta hasta que terminó, con la hora que guarda el servidor (no la del teléfono). La mitad tarda menos que el primer número; nueve de cada diez, menos que el segundo.',
    ],
    capturas: [
      cap(
        'embudo-tiempos',
        'es',
        'El Embudo de registro de la app de clientes con las tarjetas Empiezan, Terminan, Tardan y Nueve de cada diez arriba de la tabla de pasos.',
        'Los cuatro números arriba del embudo.',
      ),
    ],
    preguntas: [
      '¿Cuántos clientes terminan su registro?',
      '¿Cuánto tarda un cliente en registrarse?',
    ],
    pasos: [
      'Abre «Embudo de registro» en el menú.',
      'Elige la app (clientes o Divoox Driver) y el período.',
      'Lee los cuatro números de arriba y, debajo, en qué paso se quedan.',
    ],
  },
  en: {
    id: 'signup-funnel-times',
    titulo: 'How many start, finish and how long sign-up takes',
    resumen:
      'At the top of the Sign-up funnel you see four numbers: how many start, how many finish, how long half of them take and how long nine in ten take. It works for the customer app and for Divoox Driver.',
    explicacion: [
      '“Start” are the people who opened the sign-up screen in the period.',
      '“Finish” are the real accounts of the period that confirmed their phone (customers) or sent their documents (drivers). Test accounts don’t count.',
      '“Time” is measured from when the account was created until it finished, with the time the server saves (not the phone’s). Half take less than the first number; nine in ten, less than the second.',
    ],
    capturas: [
      cap(
        'embudo-tiempos',
        'en',
        'The Sign-up funnel of the customer app with the Start, Finish, Time and Nine in ten cards above the steps table.',
        'The four numbers above the funnel.',
      ),
    ],
    preguntas: [
      'How many customers finish signing up?',
      'How long does a customer take to sign up?',
    ],
    pasos: [
      'Open “Sign-up funnel” in the menu.',
      'Pick the app (customers or Divoox Driver) and the period.',
      'Read the four numbers at the top and, below, the step where people stop.',
    ],
  },
};
