import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CUPON-COMIDA (25 dic 2026, Richard) — Venezuela y todo país con pago directo al restaurante. El
 * generador de cupones de comida: Divoox le compra la comida a un restaurante y reparte cupones de un
 * solo uso. Ayuda INTERNA (nunca va a Docs públicos). Las capturas las saca
 * scripts/docs/capturas-cupon-comida.mjs: en español con El Vigía, en inglés con Novi.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `cupon-comida-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const cuponComida: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'food-coupons',
    titulo: 'Cupones de comida: regalar un plato que Divoox ya compró',
    resumen:
      'Cómo generar cupones de un solo uso para un restaurante, mandar cada ticket por WhatsApp o correo, ver cuáles se usaron y anular los que sobran.',
    explicacion: [
      'Un cupón de comida paga la comida, no la carrera. Divoox le compra los platos al restaurante por fuera de la app y reparte los cupones. El cliente pide por la app, escribe su cupón en la casilla de cupón del carrito y solo le paga la carrera al conductor al recibir.',
      'No es un regalo de Divoox: no usa su presupuesto ni su interruptor. Cada lote es una compra que decide el equipo, y por eso se acuerda primero con el restaurante cuántos platos son y a qué precio.',
      'Cada cupón sirve una sola vez y solo en el restaurante para el que se creó. Si el cliente pide de más, paga la diferencia al restaurante como siempre. Si el pedido se cancela, el cupón vuelve a servir solo.',
      'Cuando el cupón cubre toda la comida, al cliente no se le pide pago móvil y el restaurante no tiene que tocar «Me llegó»: su pago ya nace confirmado. El restaurante solo acepta el pedido y lo prepara.',
      'En la lista de restaurantes solo aparecen los aprobados que ya tienen platos en su carta. Si el tuyo no sale, primero hay que subir su carta.',
      'Topes fijos: cada cupón cubre hasta 20 dólares de comida y un lote lleva hasta 100 cupones.',
      'Los estados: «Sin usar» se puede mandar o anular; «Pedido en curso» ya lo escribió un cliente y su pedido va en camino; «Usado» es un pedido entregado; «Vencido» pasó su último día; «Anulado» lo apagó el equipo.',
    ],
    capturas: [
      cap(
        'generar',
        'es',
        'Formulario para generar cupones: restaurante «Perros El Parque · El Vigía», cuánto cubre cada cupón, cuántos cupones, último día que sirve, nota para el equipo y el botón «Crear los cupones».',
        'El formulario: restaurante, cuánto cubre, cuántos y hasta cuándo.',
      ),
      cap(
        'lista',
        'es',
        'Tabla de cupones con su código, restaurante, cuánto cubre y estado, y en los que están sin usar los enlaces WhatsApp, Correo, Copiar y Anular.',
        'Cada código con su estado y su ticket para mandar.',
      ),
    ],
    preguntas: [
      '¿Cómo regalo diez perros calientes de un restaurante?',
      '¿Por qué mi restaurante no aparece en la lista?',
      '¿Qué paga el cliente cuando usa un cupón de comida?',
      '¿Qué pasa con el cupón si el pedido se cancela?',
      '¿Cómo anulo los cupones que sobraron?',
    ],
    pasos: [
      'Acuerda con el restaurante el plato, el precio y cuántos vas a comprar.',
      'Abre «Regalos Divoox» en el menú de Dinero y busca «Cupones de comida».',
      'Elige el restaurante, escribe cuánto cubre cada cupón (el precio del plato) y cuántos cupones.',
      'Si quieres, pon el último día que sirve y una nota para el equipo. Toca «Crear los cupones».',
      'En la tabla, toca «WhatsApp» o «Correo» en cada cupón para mandar su ticket, o «Copiar» para pegarlo donde quieras. Un cupón por persona.',
      'Avísale al restaurante el día de la prueba para que esté pendiente de la app y acepte los pedidos.',
      'Al terminar, toca «Anular» en los que quedaron sin usar.',
    ],
    nota: 'Divoox le paga la comida al restaurante por fuera de la app. El cupón no mueve saldo de nadie.',
  },
  en: {
    id: 'food-coupons',
    titulo: 'Food coupons: gift a dish Divoox already bought',
    resumen:
      'How to generate single-use coupons for a restaurant, send each ticket by WhatsApp or email, see which ones were used and void the leftovers.',
    explicacion: [
      'A food coupon pays for the food, not the delivery. Divoox buys the dishes from the restaurant outside the app and hands out the coupons. The customer orders in the app, types the coupon in the cart’s coupon field and only pays the delivery to the driver on arrival.',
      'It is not a Divoox gift: it doesn’t use that budget or its switch. Each batch is a purchase the team decides, so first agree with the restaurant on how many dishes and at what price.',
      'Each coupon works once and only at the restaurant it was created for. If the customer orders more, they pay the difference to the restaurant as usual. If the order is canceled, the coupon works again on its own.',
      'When the coupon covers all the food, the customer is not asked for a payment and the restaurant doesn’t have to confirm one: the payment is born confirmed. The restaurant only accepts the order and prepares it.',
      'The restaurant list only shows approved restaurants that already have dishes on their menu. If yours is missing, upload its menu first.',
      'Fixed limits: each coupon covers up to 20 dollars of food and a batch has up to 100 coupons.',
      'Statuses: “Unused” can be sent or voided; “Order in progress” was typed by a customer and the order is on its way; “Used” is a delivered order; “Expired” is past its last day; “Voided” was turned off by the team.',
    ],
    capturas: [
      cap(
        'generar',
        'en',
        'Form to generate coupons: restaurant “Main Street Hot Dogs · Novi”, how much each coupon covers, how many coupons, last day it works, note for the team and the “Create the coupons” button.',
        'The form: restaurant, how much it covers, how many and until when.',
      ),
      cap(
        'lista',
        'en',
        'Coupon table with code, restaurant, how much it covers and status, and for unused ones the WhatsApp, Email, Copy and Void links.',
        'Each code with its status and its ticket to send.',
      ),
    ],
    preguntas: [
      'How do I gift ten hot dogs from a restaurant?',
      'Why is my restaurant missing from the list?',
      'What does the customer pay when using a food coupon?',
      'What happens to the coupon if the order is canceled?',
      'How do I void leftover coupons?',
    ],
    pasos: [
      'Agree with the restaurant on the dish, the price and how many you will buy.',
      'Open “Divoox gifts” in the Money menu and find “Food coupons”.',
      'Pick the restaurant, type how much each coupon covers (the price of the dish) and how many coupons.',
      'Optionally set the last day it works and a note for the team. Tap “Create the coupons”.',
      'In the table, tap “WhatsApp” or “Email” on each coupon to send its ticket, or “Copy” to paste it anywhere. One coupon per person.',
      'Tell the restaurant the day of the test so they watch the app and accept the orders.',
      'When done, tap “Void” on the unused ones.',
    ],
    nota: 'Divoox pays the restaurant for the food outside the app. The coupon moves nobody’s balance.',
  },
};
