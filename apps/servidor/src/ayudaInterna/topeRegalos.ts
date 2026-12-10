import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-REGALOS-TOPE-ZONA (9 dic 2026, orden de Richard por Gerencia) — todos los países, por zona. El tope
 * de los regalos de cada zona: quién enciende o sube un regalo (solo el dueño, con su motivo), el tope
 * de 100 USD y 25 USD al día, el aviso del 80 % en la campana y la vista «Regalos encendidos por zona».
 * Ayuda INTERNA (nunca va a Docs públicos). Las capturas las saca
 * scripts/recorrido/capturas-regalos-tope-zona.mjs: en español con El Vigía, en inglés con Novi.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `regalos-tope-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const topeRegalos: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'zone-gift-limits',
    titulo: 'Tope de los regalos por zona: quién los enciende y cuánto pueden gastar',
    resumen:
      'Ningún regalo de una zona se enciende ni sube su presupuesto, su tope del día o su monto sin la firma del dueño de Divoox, con su motivo. Una zona no pasa de 100 dólares de presupuesto ni de 25 al día sin esa firma. Al 80 % gastado, la campana avisa.',
    explicacion: [
      'Qué regalos cuenta: la bienvenida y la fidelidad de los clientes (Saldo Divoox), el regalo de arranque de los conductores, el regalo de bienvenida de los comercios y los cupos de campaña. Todos son por zona.',
      'Quién firma: solo el dueño de Divoox. Cuando el dueño enciende o sube un regalo, el panel le pide el motivo. El motivo queda en la auditoría con su nombre, la zona, el regalo y lo que cambió.',
      'Qué pide firma: encender un regalo; subir su presupuesto, su tope de 24 horas o el monto por persona; quitar el tope del día (cuenta como subirlo); y cualquier cambio que deje a la zona por encima del tope.',
      'El tope de la zona: sumando todos sus regalos encendidos en dólares, una zona no pasa de 100 dólares de presupuesto ni de 25 dólares al día. Un regalo sin tope del día cuenta con todo su presupuesto como si lo pudiera gastar en un día.',
      'Lo que cualquiera del equipo puede hacer: apagar un regalo, bajar su presupuesto, bajar su tope del día o bajar el monto. Nada de eso pide firma.',
      'Si no eres el dueño e intentas encender o subir, el panel te dice que lo firma solo el dueño. No se guarda nada: pídeselo.',
      'Las ciudades nuevas nacen con sus regalos preparados pero apagados, dentro del tope. Al activar una zona con su Gerente, los cupos de campaña y el regalo de los comercios también quedan apagados, y la campana avisa que esperan la firma del dueño.',
      'La campana: cuando un regalo encendido gasta el 80 % de su presupuesto, llega un aviso con el nombre de la zona. Sale una sola vez; si el dueño sube el presupuesto, avisa otra vez al llegar al 80 % del nuevo. Tocarlo te lleva a «Regalos encendidos por zona».',
      'La bienvenida de clientes es un cupo de personas: con 5 dólares y 625 de presupuesto, son 125 personas. Lo que vence sin usarse no devuelve cupo. Cuando entra el último regalo que cabe, la regla se apaga sola y la campana avisa; la persona siguiente no recibe nada ni queda en espera.',
      'La vista: en Configuración, «Regalos encendidos por zona» muestra cada zona con sus regalos encendidos, lo gastado de cada uno, las últimas 24 horas y la suma de la zona frente al tope. Lo que llegó al 80 % lleva la marca roja «Llegó al 80 %».',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La sección «Regalos encendidos por zona» con El Vigía: la suma de la zona, el arranque de conductores gastado al 83 % con la marca «Llegó al 80 %», la bienvenida de clientes y la de comercios.',
        'Cada zona con sus regalos encendidos, lo gastado y la suma frente al tope.',
      ),
      cap(
        'sin-firma',
        'es',
        'Alguien del equipo que no es el dueño intenta encender el regalo «Por viajes» de El Vigía y el panel responde que lo firma solo el dueño.',
        'Si no eres el dueño, encender o subir no se guarda: pídeselo.',
      ),
      cap(
        'campana',
        'es',
        'La campana abierta con el aviso «Regalos de una zona: revisa el presupuesto» de El Vigía.',
        'Al 80 % gastado, la campana avisa una vez y lleva a la vista de regalos.',
      ),
    ],
    preguntas: [
      '¿Quién puede encender un regalo de una zona?',
      '¿Por qué no me deja encender el regalo de arranque?',
      '¿Cuánto puede gastar una zona en regalos?',
      '¿Cómo sé qué regalos están encendidos y cuánto llevan gastado?',
      '¿Por qué una ciudad nueva no está regalando?',
    ],
    pasos: [
      'Abre Configuración y baja a «Regalos encendidos por zona» para ver lo que hay encendido y lo gastado.',
      'Para encender o subir un regalo, el dueño lo cambia en su pantalla (Regalos automáticos, Saldo de conductores o Cupos de campaña) y toca guardar.',
      'El panel le pide el motivo: lo escribe y acepta. Queda en la auditoría con su nombre.',
      'Para apagar o bajar un regalo, cualquiera del equipo lo cambia y guarda: no pide firma.',
    ],
    nota: 'El tope existe porque, en Guayana, dos regalos encendidos con presupuesto grande regalaron más de lo planeado en dos días. Antes de pedirle al dueño que suba un regalo, mira lo gastado en esta vista.',
  },
  en: {
    id: 'zone-gift-limits',
    titulo: 'Gift limits by zone: who turns gifts on and how much they can spend',
    resumen:
      'No gift in a zone is turned on, and none raises its budget, daily limit or amount, without the Divoox owner’s signature and a reason. A zone can’t go over 100 dollars of budget or 25 a day without that signature. At 80% spent, the bell lets you know.',
    explicacion: [
      'Which gifts count: the customer welcome and loyalty gifts (Divoox Balance), the driver starter gift, the merchant welcome gift and the campaign spots. They are all by zone.',
      'Who signs: only the Divoox owner. When the owner turns on or raises a gift, the panel asks for a reason. The reason goes into the audit log with their name, the zone, the gift and what changed.',
      'What needs a signature: turning a gift on; raising its budget, its 24-hour limit or the amount per person; removing the daily limit (that counts as raising it); and any change that puts the zone over the limit.',
      'The zone limit: adding up all its gifts that are on in dollars, a zone can’t go over 100 dollars of budget or 25 dollars a day. A gift with no daily limit counts its whole budget as if it could spend it in one day.',
      'What anyone on the team can do: turn a gift off, lower its budget, lower its daily limit or lower the amount. None of that needs a signature.',
      'If you’re not the owner and you try to turn on or raise a gift, the panel tells you only the owner can sign it. Nothing is saved: ask them.',
      'New cities start with their gifts set up but turned off, within the limit. When a zone is activated with its Zone Manager, the campaign spots and the merchant gift also stay off, and the bell says they’re waiting for the owner’s signature.',
      'The bell: when a gift that’s on spends 80% of its budget, a notice arrives with the zone’s name. It comes once; if the owner raises the budget, it comes again at 80% of the new one. Tapping it takes you to “Gifts turned on by zone.”',
      'The customer welcome gift is a number of people: with 5 dollars and a 625-dollar budget, that’s 125 people. Gifts that expire unused don’t free up spots. When the last gift that fits goes out, the rule turns itself off and the bell lets you know; the next person gets nothing and isn’t put on hold.',
      'The view: in Settings, “Gifts turned on by zone” shows each zone with its gifts that are on, what each one spent, the last 24 hours and the zone total against the limit. Anything at 80% has the red “Reached 80%” mark.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The “Gifts turned on by zone” section with Novi: the zone total, the driver starter gift 83% spent with the “Reached 80%” mark, the customer welcome and the merchant welcome.',
        'Each zone with its gifts that are on, what they spent and the total against the limit.',
      ),
      cap(
        'sin-firma',
        'en',
        'A team member who isn’t the owner tries to turn on the “For rides” gift in Novi and the panel answers that only the owner can sign it.',
        'If you’re not the owner, turning on or raising isn’t saved: ask them.',
      ),
      cap(
        'campana',
        'en',
        'The open bell with the “Zone gifts: check the budget” notice for Novi.',
        'At 80% spent, the bell lets you know once and takes you to the gifts view.',
      ),
    ],
    preguntas: [
      'Who can turn on a gift in a zone?',
      'Why won’t it let me turn on the starter gift?',
      'How much can a zone spend on gifts?',
      'How do I see which gifts are on and how much they spent?',
      'Why isn’t a new city giving gifts?',
    ],
    pasos: [
      'Open Settings and scroll to “Gifts turned on by zone” to see what’s on and what it spent.',
      'To turn on or raise a gift, the owner changes it on its screen (Automatic gifts, Driver balance or Campaign spots) and taps save.',
      'The panel asks for the reason: they type it and accept. It goes into the audit log with their name.',
      'To turn a gift off or lower it, anyone on the team changes it and saves: no signature needed.',
    ],
    nota: 'The limit exists because, in one city, two gifts with large budgets gave away more than planned in two days. Before asking the owner to raise a gift, check what it spent in this view.',
  },
};
