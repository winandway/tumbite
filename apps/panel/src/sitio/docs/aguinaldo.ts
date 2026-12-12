import type { Idioma } from '@tumbite/compartido';
import { NOMBRE_PROMO_FUNDADOR } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia) — las guías públicas de «El Aguinaldo
 * Divoox»: una para el cliente («Para pedir») y otra para el conductor («Para conductores»), en
 * español e inglés. El nombre sale de `NOMBRE_PROMO_FUNDADOR` (una sola pieza). Sin ciudades, sin
 * cifras internas y sin nada del panel de operaciones (C-DOCS-SIN-INTERNO). Las capturas las toma
 * `scripts/recorrido/capturas-aguinaldo.mjs` (español en El Vigía, inglés en Novi).
 */
export const CAPTURAS_AGUINALDO = ['cliente', 'driver-condiciones', 'driver-avance'] as const;

const foto = (
  nombre: (typeof CAPTURAS_AGUINALDO)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({ src: `/docs/aguinaldo-${nombre}-${idioma}.webp`, alt, pie });

const N_ES = NOMBRE_PROMO_FUNDADOR.es as string;
const N_EN = NOMBRE_PROMO_FUNDADOR.en as string;

const CLIENTE_ES: Guia = {
  id: 'divoox-aguinaldo-first-ride',
  titulo: `${N_ES}: tu primera carrera`,
  resumen:
    'Si eres cliente nuevo en una ciudad donde está activa, tu primera carrera en Moto o en Carro va por cuenta de un Conductor Fundador, hasta 2 dólares. Si cuesta más, pagas solo la diferencia.',
  explicacion: [
    `${N_ES} es el regalo de diciembre de los Conductores Fundadores de tu ciudad: ellos invitan la primera carrera de los clientes nuevos. Lo ves en una tarjeta negra al abrir la app: «${N_ES} · tu primera carrera, hasta 2 dólares».`,
    'Pides tu carrera como siempre, en Moto o en Carro, y la pagas en efectivo o Pago Móvil. Al cotizar ya ves el precio tachado: hasta 2 dólares no pagas nada, y si la carrera cuesta más, le pagas al conductor solo la diferencia. No hay vuelto: si la carrera cuesta menos, no recibes dinero de regreso.',
    'Es una sola vez por persona y por número de celular, y solo para la primera carrera de una cuenta nueva con el celular confirmado.',
    'Tu carrera invitada la lleva un Conductor Fundador. Si en ese momento no hay uno libre cerca, la app te lo dice con calma: tu invitación te espera y no la pierdes. Puedes pedirla más tarde o viajar normal ahora.',
    'La promoción termina cuando los Conductores Fundadores completan sus carreras o en su fecha de cierre. Ese día, la tarjeta dice «Promoción terminada».',
  ],
  capturas: [
    foto(
      'cliente',
      'es',
      `La tarjeta negra del inicio de la app: «${N_ES} · tu primera carrera, hasta 2 dólares», con cómo se usa.`,
      'La tarjeta que ves en el inicio si tu primera carrera está invitada.',
    ),
  ],
  preguntas: [
    `¿Qué es ${N_ES}?`,
    '¿Cuánto cubre mi primera carrera invitada?',
    '¿Qué pasa si no hay un Conductor Fundador cerca?',
    '¿Me devuelven el cambio si la carrera cuesta menos?',
    '¿Cuántas veces puedo usarlo?',
  ],
  pasos: [
    'Abre la app y mira la tarjeta negra del inicio: si dice que tu primera carrera está invitada, ya la tienes.',
    'Toca Moto o Viajes (Carro), escribe tu recogida y tu destino.',
    'Mira el precio: la parte invitada aparece tachada y debajo ves lo que pagas, si pagas algo.',
    'Elige efectivo o Pago Móvil y pide tu carrera.',
    'Si la app te dice que tu invitación te espera, pídela más tarde: no la pierdes.',
  ],
  nota: 'Es solo para la primera carrera de una cuenta nueva, una vez por persona.',
};

const CLIENTE_EN: Guia = {
  id: 'divoox-aguinaldo-first-ride',
  titulo: `${N_EN}: your first ride`,
  resumen:
    'If you’re a new customer in a city where it’s active, your first Moto or Car ride is treated by a Founding Driver, up to 2 dollars. If it costs more, you only pay the difference.',
  explicacion: [
    `${N_EN} is a December gift from your city’s Founding Drivers: they treat new customers to their first ride. You see it on a black card when you open the app: “${N_EN} · your first ride, up to 2 dollars.”`,
    'You request your ride as usual, by Moto or Car, and pay in cash. When you get your price you already see it crossed out: up to 2 dollars you pay nothing, and if the ride costs more, you only pay the driver the difference. There’s no change: if the ride costs less, you don’t get money back.',
    'It’s once per person and per phone number, and only for the first ride of a new account with a confirmed phone number.',
    'A Founding Driver takes your treated ride. If none is free nearby at that moment, the app tells you: your invitation waits for you and you won’t lose it. You can request it later or ride as usual now.',
    'The promotion ends when the Founding Drivers complete their rides or on its end date. That day, the card says “Promotion ended.”',
  ],
  capturas: [
    foto(
      'cliente',
      'en',
      `The black card on the app’s home screen: “${N_EN} · your first ride, up to 2 dollars,” with how it works.`,
      'The card you see on the home screen when your first ride is treated.',
    ),
  ],
  preguntas: [
    `What is ${N_EN}?`,
    'How much does my treated first ride cover?',
    'What happens if there’s no Founding Driver nearby?',
    'Do I get change back if the ride costs less?',
    'How many times can I use it?',
  ],
  pasos: [
    'Open the app and look at the black card on the home screen: if it says your first ride is treated, you have it.',
    'Tap Moto or Rides (Car) and enter your pickup and destination.',
    'Check the price: the treated part is crossed out, and below it you see what you pay, if anything.',
    'Choose cash and request your ride.',
    'If the app says your invitation is waiting, request it later: you won’t lose it.',
  ],
  nota: 'It’s only for the first ride of a new account, once per person.',
};

const CONDUCTOR_ES: Guia = {
  id: 'founding-driver-aguinaldo',
  titulo: `Conductor Fundador y ${N_ES}`,
  resumen:
    'En las ciudades donde está activa, puedes apuntarte como Conductor Fundador: invitas la primera carrera de clientes nuevos, ganas tu título y puntos, y al completar tus 20 carreras recibes tu aguinaldo: 15 días sin que Divoox te cobre nada.',
  explicacion: [
    `En el inicio de Divoox Driver ves la tarjeta «Conductor Fundador» con ${N_ES} y cuántos cupos quedan en tu ciudad. Los cupos son limitados: cuando se llenan, la tarjeta lo dice y ya nadie más se puede apuntar.`,
    'Antes de apuntarte, la app te muestra todas las condiciones. Invitas la primera carrera de clientes nuevos, hasta 2 dólares cada una; si cuesta más, el cliente te paga la diferencia en mano. Recibes como máximo 20 carreras invitadas en total y 6 por día. No sabrás cuál es la invitada: llega como cualquier otra. Una vez apuntado, no puedes salirte.',
    'En la parte invitada de la carrera, Divoox no te cobra comisión. Por cada carrera invitada ganas 100 puntos y desde la primera tu perfil muestra «Conductor Fundador · Inicio».',
    'Al completar tus 20 carreras invitadas subes a Conductor Fundador Bronce y recibes tu aguinaldo: 15 días sin que Divoox te cobre nada, una sola vez. Desde ahí ya no recibes más carreras invitadas.',
    'La promoción termina en su fecha de cierre, que ves en las condiciones, o antes si todos los cupos completan sus carreras. Si para entonces no llegaste a 20, conservas tu título y tus puntos, pero los 15 días sin cobro son solo para quien completa las 20. Si tu aguinaldo ya empezó, corre completo.',
  ],
  capturas: [
    foto(
      'driver-condiciones',
      'es',
      'Las condiciones del Conductor Fundador en Divoox Driver, con el botón verde «Acepto y me apunto».',
      'Las condiciones, claras antes de apuntarte.',
    ),
    foto(
      'driver-avance',
      'es',
      'La tarjeta del Conductor Fundador ya apuntado: su nivel, sus carreras invitadas de 20 y sus puntos, con la barra de avance.',
      'Tu avance hacia Bronce y tu aguinaldo.',
    ),
  ],
  preguntas: [
    '¿Qué es un Conductor Fundador?',
    '¿Cuántas carreras invitadas recibo?',
    '¿Divoox me cobra comisión en la carrera invitada?',
    '¿Qué es el aguinaldo del Conductor Fundador?',
    '¿Qué pasa si la promoción termina antes de que complete mis 20 carreras?',
    '¿Me puedo salir del programa?',
  ],
  pasos: [
    'Abre Divoox Driver y busca en el inicio la tarjeta «Conductor Fundador».',
    'Toca «Quiero ser Conductor Fundador».',
    'Lee todas las condiciones con calma.',
    'Si estás de acuerdo, toca «Acepto y me apunto».',
    'Conéctate como siempre: las carreras invitadas llegan como cualquier otra.',
    'Mira en la tarjeta cuántas llevas de 20 y tus puntos.',
  ],
  nota: 'Una vez apuntado no puedes salirte, así que lee las condiciones antes de aceptar.',
};

const CONDUCTOR_EN: Guia = {
  id: 'founding-driver-aguinaldo',
  titulo: `Founding Driver and ${N_EN}`,
  resumen:
    'In cities where it’s active, you can join as a Founding Driver: you treat new customers to their first ride, earn your title and points, and when you complete your 20 rides you get your aguinaldo (a December gift): 15 days with no Divoox fees.',
  explicacion: [
    `On the Divoox Driver home screen you see the “Founding Driver” card with ${N_EN} and how many spots are left in your city. Spots are limited: when they fill up, the card says so and no one else can join.`,
    'Before you join, the app shows you all the conditions. You treat new customers to their first ride, up to 2 dollars each; if it costs more, the customer pays you the difference in hand. You get at most 20 treated rides in total and 6 per day. You won’t know which ride is the treated one: it comes in like any other. Once you join, you can’t leave.',
    'Divoox charges you no commission on the treated part of the ride. Each treated ride earns you 100 points, and from the first one your profile shows “Founding Driver · Starter.”',
    'When you complete your 20 treated rides, you move up to Founding Driver Bronze and get your aguinaldo: 15 days with no Divoox fees, once. From then on you no longer get treated rides.',
    'The promotion ends on its end date, which you see in the conditions, or earlier if every spot completes its rides. If you haven’t reached 20 by then, you keep your title and your points, but the 15 fee-free days are only for those who complete all 20. If your aguinaldo already started, it runs in full.',
  ],
  capturas: [
    foto(
      'driver-condiciones',
      'en',
      'The Founding Driver conditions in Divoox Driver, with the green “I accept and join” button.',
      'The conditions, clear before you join.',
    ),
    foto(
      'driver-avance',
      'en',
      'The Founding Driver card after joining: the level, the treated rides out of 20, and the points, with the progress bar.',
      'Your progress toward Bronze and your aguinaldo.',
    ),
  ],
  preguntas: [
    'What is a Founding Driver?',
    'How many treated rides do I get?',
    'Does Divoox charge me commission on the treated ride?',
    'What is the Founding Driver aguinaldo?',
    'What happens if the promotion ends before I complete my 20 rides?',
    'Can I leave the program?',
  ],
  pasos: [
    'Open Divoox Driver and find the “Founding Driver” card on the home screen.',
    'Tap “I want to be a Founding Driver.”',
    'Read all the conditions carefully.',
    'If you agree, tap “I accept and join.”',
    'Go online as usual: treated rides come in like any other.',
    'Check the card to see how many of your 20 you’ve done and your points.',
  ],
  nota: 'Once you join you can’t leave, so read the conditions before you accept.',
};

export const GUIAS_AGUINALDO: Record<Idioma, { cliente: Guia; conductor: Guia }> = {
  es: { cliente: CLIENTE_ES, conductor: CONDUCTOR_ES },
  en: { cliente: CLIENTE_EN, conductor: CONDUCTOR_EN },
};
