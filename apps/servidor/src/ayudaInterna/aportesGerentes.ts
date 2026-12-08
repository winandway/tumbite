import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-APORTES-GERENTE (8 dic 2026, orden de Richard) — todos los países. La sección «Aportes de
 * Gerentes» del superadmin (Dinero): la meta de cada Gerente de Zona por ciudad, anotar cada aporte
 * con su captura, lo gastado del aporte y la lista «Quién paga qué» del contrato. Ayuda INTERNA
 * (nunca va a Docs públicos: allí solo va lo que ve el Gerente en su panel).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), tomadas con
 * `scripts/docs/capturas-aportes.mjs` contra el servidor local, con datos neutros.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `aportes-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const aportesGerentes: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'manager-contributions',
    titulo: 'Aportes de Gerentes: la meta, cada pago con su captura y quién paga qué',
    resumen:
      'En «Aportes de Gerentes» llevas lo que cada Gerente de Zona aporta para la campaña de su zona, ciudad por ciudad: cuánto se comprometió, cuánto lleva, cuánto falta, si va atrasado y en qué se usó. Solo cuenta lo que está anotado con su captura.',
    explicacion: [
      'Dónde está: menú, en Dinero, «Aportes de Gerentes». Se ve con el permiso de ver dinero; para anotar, anular o cambiar algo hace falta el de configurar dinero. Cada cambio queda en la auditoría con el nombre de quien lo hizo.',
      'Arriba eliges al Gerente de Zona. Salen los que ya tienen meta y, aparte, los Gerentes que todavía no tienen ninguna, para abrirles la primera. No se crea otro Gerente: es el mismo de «Gerentes de Zona».',
      'Cada ciudad es una meta propia: el total comprometido, la cuota (por ejemplo, mil dólares cada siete días) y desde qué fecha. Con eso el sistema saca las fechas comprometidas y dice si va al día o cuánto lleva atrasado. Una ciudad nueva, como Maracaibo, se agrega con «Agregar ciudad», sin tocar nada más. Si la ciudad está ligada a su zona, los regalos de bienvenida que ya se dieron allí se descuentan del aporte.',
      '«Anotar aporte» pide la fecha y hora del pago, el monto en dólares, el medio (USDT, efectivo en dólares, Zelle, transferencia, bolívares u otro), lo que pagó en su moneda, la referencia o el destinatario y la captura del pago. Sin captura, «Guardar» no se activa y debajo dice qué falta. La captura se sube desde archivos o con «Tomar foto», y después se ve con «Ver captura» en la lista.',
      'Si el pago no dice a qué ciudad va, deja «Repartido entre sus ciudades según la meta»: se reparte en proporción a la meta de cada una.',
      '«Anotar gasto» registra lo que se gastó del aporte (publicidad, videos, operación u otro), también con su captura. El disponible de cada ciudad es lo aportado menos lo gastado y los regalos.',
      'Nada se borra. Un aporte o un gasto anotado por error se anula desde los tres puntos, con el motivo: queda tachado en la lista y deja de contar.',
      '«Quién paga qué» es la lista del contrato, cláusula por cláusula. «Cargar la lista del contrato» la llena con el contrato vigente de Gerente de Zona. En cada fila eliges quién paga (el Gerente, sale del aporte, Divoox, o no está en el contrato) y el estado (pagado, pendiente, a cargo de Divoox, a cargo del Gerente). Lo que el contrato no dice queda como «No está en el contrato».',
      'El Gerente ve en su panel, en «Mi caja», solo lo suyo: su meta por ciudad, lo aportado, lo que falta, las fechas y sus pagos. No ve las notas del equipo ni las capturas.',
    ],
    capturas: [
      cap(
        'resumen',
        'es',
        'La pantalla Aportes de Gerentes con el Gerente elegido, las tarjetas Meta, Aportado, Falta, Atrasado y Disponible del aporte, y una tarjeta por ciudad con su barra de avance.',
        'El resumen del Gerente y una tarjeta por ciudad.',
      ),
      cap(
        'anotar',
        'es',
        'El formulario Anotar aporte con la ciudad, la fecha y hora, el monto en dólares, el medio USDT, lo que pagó en su moneda, la referencia y la captura del pago ya subida.',
        'Anotar aporte: sin la captura no se puede guardar.',
      ),
      cap(
        'tabla',
        'es',
        'La lista de aportes anotados con la fecha, la ciudad, el monto, el medio, quién lo anotó y la captura abierta con «Ver captura».',
        'Cada pago con su captura y quién lo anotó.',
      ),
      cap(
        'quien-paga',
        'es',
        'La tabla Quién paga qué con cada concepto del contrato, su cláusula, quién paga y el estado.',
        'Quién paga qué, cláusula por cláusula.',
      ),
    ],
    preguntas: [
      '¿Dónde anoto lo que pagó un Gerente de Zona?',
      '¿Cómo sé si un Gerente va atrasado con su aporte?',
      '¿Cómo agrego otra ciudad al aporte de un Gerente?',
      '¿Qué hago si anoté un aporte por error?',
      '¿Quién paga la ropa, los videos o los regalos?',
      '¿Qué ve el Gerente de su aporte?',
    ],
    pasos: [
      'Abre el menú y, en Dinero, toca «Aportes de Gerentes».',
      'Elige al Gerente de Zona. Si no tiene meta, toca «Agregar ciudad» y escribe la ciudad, la meta, la cuota, cada cuántos días y desde cuándo.',
      'Cuando pague, toca «Anotar aporte», llena el monto, el medio y la referencia, y sube la captura o toma la foto. Toca «Guardar».',
      'Para lo que se gaste del aporte, toca «Anotar gasto» y sube su comprobante.',
      'Si algo se anotó mal, toca los tres puntos de esa fila, «Anular», y escribe el motivo.',
      'En «Quién paga qué», toca «Cargar la lista del contrato» la primera vez y ajusta el estado de cada fila.',
    ],
    nota: 'Solo vale lo que está anotado con su captura. Los montos y las metas los decide Richard.',
  },
  en: {
    id: 'manager-contributions',
    titulo:
      'Zone Manager contributions: the goal, each payment with its screenshot and who pays for what',
    resumen:
      'In “Zone Manager contributions” you track what each Zone Manager contributes to their zone’s campaign, city by city: what they committed, what they have paid, what is left, whether they are behind and what it was spent on. Only what is recorded with its screenshot counts.',
    explicacion: [
      'Where it is: menu, under Money, “Zone Manager contributions”. You see it with the view money permission; recording, voiding or changing anything needs the configure money permission. Every change is logged with the name of whoever made it.',
      'At the top you choose the Zone Manager. You see the ones who already have a goal and, separately, the Managers who have none yet, to open their first one. No new Manager is created: it is the same one from “Zone Managers”.',
      'Each city is its own goal: the total committed, the installment (for example, a thousand dollars every seven days) and the start date. From that the system works out the committed dates and says whether they are up to date or how much they are behind. A new city is added with “Add city”, nothing else to change. If the city is linked to their zone, the welcome gifts already given there are taken from the contribution.',
      '“Record contribution” asks for the payment date and time, the amount in dollars, the method (USDT, cash in dollars, Zelle, bank transfer, bolívars or other), what they paid in their currency, the reference or recipient and the payment screenshot. Without a screenshot, “Save” stays off and the form says what is missing. The screenshot is uploaded from files or with “Take photo”, and later you open it with “See screenshot” in the list.',
      'If the payment does not say which city it is for, leave “Split across their cities by goal”: it is split in proportion to each city’s goal.',
      '“Record expense” logs what was spent from the contribution (advertising, videos, operations or other), also with its screenshot. Each city’s available amount is what was contributed minus expenses and gifts.',
      'Nothing is deleted. A contribution or expense recorded by mistake is voided from the three dots, with a reason: it shows crossed out in the list and no longer counts.',
      '“Who pays for what” is the agreement list, clause by clause. “Load the agreement list” fills it from the current Zone Manager agreement. On each row you choose who pays (the Zone Manager, paid from the contribution, Divoox, or not in the agreement) and the status (paid, pending, Divoox’s responsibility, Zone Manager’s responsibility). Whatever the agreement does not say stays as “Not in the agreement”.',
      'The Manager sees only their own figures in their panel, under “My register”: their goal by city, what they contributed, what is left, the dates and their payments. They do not see the team’s notes or the screenshots.',
    ],
    capturas: [
      cap(
        'resumen',
        'en',
        'The Zone Manager contributions screen with the selected Manager, the Goal, Contributed, Remaining, Behind and Contribution available cards, and one card per city with its progress bar.',
        'The Manager’s summary and one card per city.',
      ),
      cap(
        'anotar',
        'en',
        'The Record contribution form with the city, the date and time, the amount in dollars, the USDT method, what they paid in their currency, the reference and the uploaded payment screenshot.',
        'Record contribution: it cannot be saved without the screenshot.',
      ),
      cap(
        'tabla',
        'en',
        'The list of recorded contributions with the date, city, amount, method, who recorded it and the screenshot opened with “See screenshot”.',
        'Each payment with its screenshot and who recorded it.',
      ),
      cap(
        'quien-paga',
        'en',
        'The Who pays for what table with each agreement item, its clause, who pays and the status.',
        'Who pays for what, clause by clause.',
      ),
    ],
    preguntas: [
      'Where do I record what a Zone Manager paid?',
      'How do I know if a Manager is behind on their contribution?',
      'How do I add another city to a Manager’s contribution?',
      'What do I do if I recorded a contribution by mistake?',
      'Who pays for uniforms, videos or gifts?',
      'What does the Manager see about their contribution?',
    ],
    pasos: [
      'Open the menu and, under Money, tap “Zone Manager contributions”.',
      'Choose the Zone Manager. If they have no goal, tap “Add city” and enter the city, the goal, the installment, every how many days and from when.',
      'When they pay, tap “Record contribution”, fill in the amount, the method and the reference, and upload the screenshot or take the photo. Tap “Save”.',
      'For anything spent from the contribution, tap “Record expense” and upload its receipt.',
      'If something was recorded wrong, tap the three dots on that row, “Void”, and write the reason.',
      'In “Who pays for what”, tap “Load the agreement list” the first time and adjust the status of each row.',
    ],
    nota: 'Only what is recorded with its screenshot counts. Richard decides the amounts and goals.',
  },
};
