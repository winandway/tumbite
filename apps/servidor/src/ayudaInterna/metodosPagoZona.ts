import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-METODOS-PAGO-POR-ZONA (26 dic 2026, Richard por Gerencia) — todos los países. Ayuda INTERNA del
 * equipo: cómo se apaga una forma de pago de los viajes en una ciudad. Capturas en la carpeta privada
 * (~/Divoox-privado/ayuda-interna/capturas), tomadas con scripts/docs/capturas-metodos-pago-zona.mjs:
 * en español con Caracas, en inglés con Detroit.
 */
const cap = (idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `metodos-pago-zona-${idioma}.webp`,
  alt,
  pie,
});

export const metodosPagoZonaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'zone-payment-methods',
    titulo: 'Formas de pago de los viajes en una ciudad',
    resumen:
      'Cada ciudad ofrece en los viajes las formas de pago de su país. Desde la ficha de la zona se puede apagar una en esa ciudad, por ejemplo mientras todavía no está probada allí. El pasajero deja de verla y no puede pedir con ella.',
    explicacion: [
      'Para qué sirve: abrir una ciudad con menos formas de pago que el resto de su país. Por ejemplo, abrir solo con efectivo y encender la otra forma de pago el día que esté comprobada de punta a punta en esa ciudad.',
      'Dónde está: Sistema y configuración, «Zonas». En la ficha de cada zona, «Formas de pago de los viajes». Sale un interruptor por cada forma de pago del país de esa ciudad.',
      'Qué cambia al apagar una: en esa ciudad, el pasajero ya no la ve al elegir cómo paga y el servidor no acepta un viaje pedido con ella, tampoco un viaje fijo. Las demás ciudades del país siguen igual.',
      'Qué no hace: no agrega una forma de pago que el país no tiene, y no deja la ciudad sin ninguna. Si intentas apagar la última, la pantalla te lo dice y no cambia nada.',
      'Vale para todo lo que se pide como viaje en esa ciudad: Moto, Carro, los envíos de persona a persona y la carga. No cambia cómo se paga la comida. Una reserva que el pasajero ya había hecho antes del cambio se respeta con la forma de pago que eligió; un viaje fijo no: su próxima salida no nace y la app le pide elegir otra.',
      'Cada cambio queda anotado con quién lo hizo y cuándo, en la bitácora del equipo.',
    ],
    capturas: [
      cap(
        'es',
        'La ficha de la zona en «Zonas» con «Formas de pago de los viajes»: Efectivo encendido y Pago Móvil apagado.',
        'En la ficha de la zona: un interruptor por cada forma de pago del país.',
      ),
    ],
    preguntas: [
      '¿Cómo abro una ciudad solo con efectivo?',
      '¿Cómo apago la tarjeta en una ciudad?',
      '¿Por qué un pasajero no ve una forma de pago en su ciudad?',
      '¿Puedo dejar una ciudad sin formas de pago?',
    ],
    pasos: [
      'Abre Sistema y configuración, «Zonas», y busca la ficha de la zona.',
      'Baja hasta «Formas de pago de los viajes».',
      'Toca el interruptor de la forma de pago que quieres apagar en esa ciudad.',
      'Lee el aviso verde: dice qué quedó apagado. Para volver a ofrecerla, toca el interruptor otra vez.',
    ],
    nota: 'Una ciudad que nadie tocó cobra como su país: no hace falta encender nada al crearla.',
  },
  en: {
    id: 'zone-payment-methods',
    titulo: 'Ride payment methods in a city',
    resumen:
      'Each city offers its country’s payment methods for rides. From the zone card you can turn one off in that city, for example while it has not been tested there yet. Riders stop seeing it and cannot request a ride with it.',
    explicacion: [
      'What it is for: opening a city with fewer payment methods than the rest of its country. For example, opening with cash only and turning on the other method the day it has been checked end to end in that city.',
      'Where it is: System and settings, “Zones”. On each zone card, “Ride payment methods”. There is one switch for each payment method of that city’s country.',
      'What changes when you turn one off: in that city, riders no longer see it when choosing how to pay, and the server does not accept a ride requested with it, including scheduled recurring rides. Other cities in the country stay the same.',
      'What it does not do: it does not add a payment method the country does not have, and it does not leave the city with none. If you try to turn off the last one, the screen tells you and nothing changes.',
      'It applies to everything requested as a ride in that city: Moto, Car, person-to-person deliveries and cargo. It does not change how food is paid. A booking the rider had already made before the change keeps the payment method they chose; a recurring ride does not: its next departure is not created and the app asks them to choose another.',
      'Every change is recorded with who made it and when, in the team log.',
    ],
    capturas: [
      cap(
        'en',
        'The zone card in “Zones” with “Ride payment methods”: Cash on and Card off.',
        'On the zone card: one switch for each payment method of the country.',
      ),
    ],
    preguntas: [
      'How do I open a city with cash only?',
      'How do I turn off card payments in a city?',
      'Why does a rider not see a payment method in their city?',
      'Can I leave a city with no payment methods?',
    ],
    pasos: [
      'Open System and settings, “Zones”, and find the zone card.',
      'Scroll to “Ride payment methods”.',
      'Tap the switch of the payment method you want to turn off in that city.',
      'Read the green notice: it says what was turned off. To offer it again, tap the switch again.',
    ],
    nota: 'A city nobody touched charges like its country: there is nothing to turn on when you create it.',
  },
};
