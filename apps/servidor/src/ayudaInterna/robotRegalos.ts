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
    titulo: 'La verificación automática de conductores',
    resumen:
      'El sistema aprueba solo al conductor que está claro, le pide otra vez la foto mala, avisa antes de que venzan la licencia y el seguro y le recuerda sus fotos a quien no envió nada. Se enciende en Verificaciones → Configuración, por país y por ciudad, con un tope por hora y otro por día.',
    explicacion: [
      'Aprueba SOLO lo claro. Tienen que cumplirse todas: la cédula se lee bien (en verde y con confianza alta), la cara es la de la foto del documento, no hay otra cuenta con la misma cédula ni con la misma cara, y la licencia y el seguro están vigentes, con su fecha leída. Además, nada de lo leído contradice lo que la persona escribió.',
      'Todo lo amarillo, lo rojo y lo que la inteligencia artificial no pudo leer va al equipo. Nunca aprueba sin lectura. Ante la duda, lo mira una persona.',
      'Nunca aprueba a alguien bloqueado: cuenta desactivada, correo o celular en la lista de bloqueos, o con un regalo en revisión por sospecha.',
      'La foto mala (borrosa, cortada o de otro documento) se le pide otra vez al conductor, sola, con el motivo en palabras simples y en su idioma. Una sola vez por documento: si la segunda llega igual, la mira una persona. Pedir una foto no es rechazar: el sistema nunca rechaza a nadie.',
      'Una licencia fotografiada de otra pantalla o un documento vencido NO se piden solos: van al equipo.',
      'También puede aprobar las fotos del vehículo que están claras (el frente, el interior y la placa cuando coincide con la escrita) y el título: se lee claro, su placa es igual a la escrita y a la de la foto de la placa, y el dueño que dice es el mismo conductor. Si el dueño es otra persona, NO lo aprueba: lo ves con la marca «dueño distinto», porque puede ser un familiar y eso lo decides tú. Se apaga con su casilla.',
      'Usa lo que ya está guardado. Lo único que lee es lo que nadie leyó: la licencia y el seguro subidos por «Tus papeles» y el título del vehículo, como mucho diez papeles cada vez, y la segunda mirada de una cara con dudas, con el mismo tope de gasto del día. Corre al llegar cada foto y además cada hora. Si la lectura de fotos falla, la tarjeta lo dice en rojo y todo va al equipo hasta que vuelva.',
      'Segunda mirada de la cara: cuando la primera comparación queda con dudas y todo lo demás está en verde, el sistema mira la cara otra vez con una pregunta más precisa, una sola vez por cada par de foto de la cara y documento: si llega una nueva de cualquiera de las dos, puede mirar de nuevo. Tiene tres estados. «Apagada»: no mira. «Solo observar», que es como viene: mira y guarda lo que vio, pero no aprueba a nadie. «Activa»: aprueba si la segunda mirada es clara. Solo el dueño de Divoox la puede activar. Una cara que la primera mirada vio distinta nunca se aprueba, y sin el permiso guardado del conductor su foto no se manda.',
      'En la ficha del conductor, la tarjeta de la cara muestra las dos miradas juntas, con su porcentaje. Mientras esté en «Solo observar» decide siempre una persona: mira la foto antes de leer el porcentaje. En Configuración hay una tabla con lo que la segunda mirada habría aprobado y lo que decidió el equipo. La columna que importa es «El equipo rechazó»: ábrelas una por una, porque el rechazo pudo ser por otro motivo.',
      'Aprueba con su propia cuenta de sistema, «Robot de verificación»: en la lista sale «Aprobada por el robot» y en el registro queda su nombre en cada decisión. Al aprobar hace lo mismo que una persona: el correo, la edad, el requisito, la activación, el regalo de arranque, los avisos y el grupo de su ciudad.',
      'Por país y por ciudad: un país sin marcar está apagado. Una ciudad puede ir distinta a su país; «Como su país» la deja seguirlo. Venezuela viene marcada.',
      'Dos topes frenan si algo raro pasa: el máximo por hora y el máximo por día. Lo que no cabe espera.',
      'Avisos de vencimiento: la licencia y el seguro ya aprobados avisan al conductor 30 y 7 días antes de vencer, una vez cada plazo.',
      'Recordatorios: quien empezó su registro y no envió nada recibe un aviso amable al día siguiente y otro a los 3 días. Nada más. Cuentan dentro de los topes de los recordatorios de registro: uno al día por persona, el tope del día, el horario local y la baja de quien pidió no recibir más.',
    ],
    capturas: [
      cap(
        'identidad-config',
        'es',
        'La tarjeta Verificación automática con el interruptor Encendida, los máximos por hora y por día, los países y sus ciudades, lo que hace sola, la lectura de fotos de hoy y la muestra del día con sus enlaces.',
        'Verificaciones → Configuración: el interruptor, los topes, los países y la muestra del día.',
      ),
      cap(
        'identidad-lista',
        'es',
        'La pestaña Pueden trabajar de Verificaciones con un conductor marcado «Aprobada por el robot».',
        'En la lista, lo que aprobó el robot dice «Aprobada por el robot».',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo la verificación automática de conductores?',
      '¿Qué aprueba sola y qué manda al equipo?',
      '¿Cómo la apago en una ciudad o en un país?',
      '¿Cómo reviso lo que aprobó sola?',
      '¿Qué pasa si la lectura de fotos falla?',
      '¿Qué es la segunda mirada de la cara?',
    ],
    pasos: [
      'Abre Verificaciones y toca «Configuración».',
      'En «Verificación automática» marca «Encendida» y escribe el máximo por hora, el máximo por día y el tamaño de la muestra.',
      'En «Dónde está encendida» marca los países. Para una ciudad distinta a su país, abre «Ciudades» y elige «Encendida» o «Apagada».',
      'En «Qué más hace sola» deja marcadas las casillas que quieras y toca «Guardar». Lo que ya estaba claro se aprueba en ese momento.',
      'Cada día abre «Muestra del día para revisar» y entra a cada ficha con «Ver ficha».',
      'Si alguna no debió pasar, entra a su ficha, toca «Quitar la aprobación», escribe el motivo y apaga la verificación automática hasta revisar qué pasó.',
      'En «Segunda mirada de la cara» elige su estado y toca «Guardar». Mira la tabla: cuántas habría aprobado y cuántas de esas rechazó el equipo.',
      'Para ver juntas sus decisiones, en Verificaciones elige «Revisión automática»: «Aprobó sola» o «Marcó dudas».',
    ],
    nota: 'El sistema nunca rechaza: lo que no está claro sigue esperando a una persona.',
  },
  en: {
    id: 'verification-robot',
    titulo: 'Automatic driver verification',
    resumen:
      'The system approves, on its own, the driver who is clear, asks again for a bad photo, warns before the license and insurance expire and reminds those who sent nothing about their photos. You turn it on in Verifications → Settings, by country and by city, with an hourly cap and a daily cap.',
    explicacion: [
      'It approves ONLY what is clear. All of these must hold: the ID reads well (green and with high confidence), the face matches the photo on the ID, no other account has the same ID number or the same face, and the license and insurance are valid, with their date read. Also, nothing read contradicts what the person typed.',
      'Anything yellow, red, or that the artificial intelligence couldn’t read goes to the team. It never approves without a reading. When in doubt, a person looks.',
      'It never approves someone blocked: a deactivated account, an email or phone on the block list, or a gift under review for suspicion.',
      'A bad photo (blurry, cropped or of another document) is requested again from the driver, automatically, with the reason in plain words and in their language. Only once per document: if the second one arrives the same, a person looks. Asking for a photo is not rejecting: the system never rejects anyone.',
      'A license photographed from another screen or an expired document is NOT requested automatically: it goes to the team.',
      'It can also approve vehicle photos that are clear (the front, the interior and the plate when it matches the typed one) and the title: it reads clearly, its plate matches the typed one and the one on the plate photo, and the owner it names is the same driver. If the owner is someone else, it does NOT approve it: you see it marked “different owner”, because it may be a relative and you decide. Its checkbox turns that off.',
      'It uses what is already saved. The only thing it reads is what nobody read: the license and insurance uploaded through “Your documents” and the vehicle title, at most ten documents each time, and the second look at an unsure face, under the same daily spending cap. It runs as each photo arrives and also every hour. If photo reading fails, the card says so in red and everything goes to the team until it is back.',
      'Second look at the face: when the first comparison is unsure and everything else is green, the system looks at the face again with a more precise question, only once for each pair of face photo and ID: if a new one of either arrives, it may look again. It has three settings. “Off”: it doesn’t look. “Observe only”, which is how it comes: it looks and saves what it saw, but approves no one. “Active”: it approves if the second look is clear. Only the owner of Divoox can make it active. A face the first look saw as different is never approved, and without the driver’s saved permission their photo isn’t sent.',
      'In the driver’s profile, the face card shows both looks together with their percentage. While it is on “Observe only” a person always decides: look at the photo before reading the percentage. Settings has a table with what the second look would have approved and what the team decided. The column that matters is “The team rejected”: open them one by one, because the reason may have been something else.',
      'It approves with its own system account, “Verification robot”: the list shows “Approved by the robot” and the log keeps its name on every decision. Approving does the same as a person: the email, the age, the requirement, the activation, the starter gift, the notices and their city group.',
      'By country and by city: an unchecked country is off. A city can differ from its country; “Same as its country” makes it follow. Venezuela comes checked.',
      'Two caps stop it if something odd happens: the hourly maximum and the daily maximum. Whatever doesn’t fit waits.',
      'Expiry warnings: an approved license and insurance warn the driver 30 and 7 days before they expire, once per deadline.',
      'Reminders: whoever started signing up and sent nothing gets a friendly notice the next day and another after 3 days. Nothing more. They count within the sign-up reminder limits: one a day per person, the daily cap, local hours and the opt-out of whoever asked to stop.',
    ],
    capturas: [
      cap(
        'identidad-config',
        'en',
        'The Automatic verification card with the On switch, the hourly and daily maximums, the countries and their cities, what it does on its own, today’s photo reading and today’s sample with its links.',
        'Verifications → Settings: the switch, the caps, the countries and today’s sample.',
      ),
      cap(
        'identidad-lista',
        'en',
        'The Can work tab of Verifications with a driver marked “Approved by the robot”.',
        'In the list, what the robot approved says “Approved by the robot”.',
      ),
    ],
    preguntas: [
      'How do I turn on automatic driver verification?',
      'What does it approve on its own and what goes to the team?',
      'How do I turn it off in a city or a country?',
      'How do I review what it approved on its own?',
      'What happens if photo reading fails?',
      'What is the second look at the face?',
    ],
    pasos: [
      'Open Verifications and tap “Settings”.',
      'In “Automatic verification” check “On” and type the hourly maximum, the daily maximum and the sample size.',
      'In “Where it is on” check the countries. For a city that differs from its country, open “Cities” and choose “On” or “Off”.',
      'In “What else it does on its own” keep the boxes you want checked and tap “Save”. Whatever was already clear gets approved right then.',
      'Every day open “Today’s sample to review” and go into each profile with “See profile”.',
      'If one shouldn’t have passed, open their profile, tap “Remove approval”, write the reason and turn automatic verification off until you check what happened.',
      'In “Second look at the face” choose its setting and tap “Save”. Check the table: how many it would have approved and how many of those the team rejected.',
      'To see its decisions together, in Verifications choose “Automatic check”: “Approved on its own” or “Flagged doubts”.',
    ],
    nota: 'The system never rejects: whatever isn’t clear keeps waiting for a person.',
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
