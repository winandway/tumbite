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
export const CAPTURAS_AGUINALDO = ['cliente', 'driver-aviso', 'driver-avance'] as const;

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
    'La promoción termina cuando se entregan todos los premios de los Conductores Fundadores o en su fecha de cierre. Ese día, la tarjeta dice «Promoción terminada».',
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
    'The promotion ends once every Founding Driver award has been given or on its end date. That day, the card says “Promotion ended.”',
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
    'En las ciudades donde Divoox te invita, puedes ser Conductor Fundador: lo aceptas en Divoox Driver con la casilla «Quiero ser Conductor Fundador». Invitas la primera carrera de clientes nuevos, ganas tu título y tus puntos, y si estás entre los primeros en completar tus 20 carreras recibes tu aguinaldo: 15 días sin que Divoox te cobre nada.',
  explicacion: [
    `Cuando ${N_ES} llega a tu ciudad, te avisamos al celular. Al abrir Divoox Driver ves en el inicio el aviso «¿Quieres ser Conductor Fundador de tu ciudad?» con todo lo que ganas, cómo funciona y las condiciones.`,
    'Lo que ganas: el título Conductor Fundador en tu perfil, con su chulito verde que ven tus clientes, desde tu primera carrera de la promoción; 100 puntos por cada una; al completar 20 subes a Conductor Fundador Bronce; y los primeros de tu ciudad en completar sus 20, hasta el número de premios que ves en el aviso, reciben su aguinaldo: 15 días sin que Divoox les cobre nada, una sola vez.',
    'Cómo funciona: son carreras de clientes nuevos. Tú les invitas su primera carrera, hasta 2 dólares; si cuesta más, el cliente te paga la diferencia en mano. Divoox no te paga dinero por estas carreras y, en la parte invitada, no te cobra comisión.',
    'Recibes como máximo 20 carreras invitadas en total y 6 por día. No sabrás cuál es la invitada: llega como cualquier otra.',
    'Para aceptar, marca la casilla «Quiero ser Conductor Fundador» y toca «Aceptar». Si todavía no te decides, toca «Ahora no»: la tarjeta queda en tu inicio con «Ver la promoción» para aceptar cuando quieras.',
    'Si aceptas antes de que la promoción abra para los clientes de tu ciudad, ya eres Conductor Fundador y las carreras invitadas empiezan ese día.',
    'La promoción dura un tiempo limitado. Si termina antes de que completes tus 20, conservas tu título y tus puntos, pero los 15 días sin cobro son solo para quien gana su premio Bronce. Si tu aguinaldo ya empezó, corre completo.',
    'Si aceptas, no puedes salirte por tu cuenta. Si después ya no quieres participar, habla con tu Gerente de Zona: él le pide a Divoox que te saque del programa y conservas lo que ya ganaste.',
  ],
  capturas: [
    foto(
      'driver-aviso',
      'es',
      'El aviso de Divoox Driver: «¿Quieres ser Conductor Fundador de tu ciudad?», lo que ganas, cómo funciona, las condiciones, la casilla «Quiero ser Conductor Fundador» marcada, «Aceptar» y «Ahora no».',
      'Lees todo y aceptas con tu chulito.',
    ),
    foto(
      'driver-avance',
      'es',
      'La tarjeta del Conductor Fundador después de aceptar: su nivel, sus carreras invitadas de 20 y sus puntos, con la barra de avance.',
      'Tu avance hacia Bronce y tu aguinaldo.',
    ),
  ],
  preguntas: [
    '¿Qué es un Conductor Fundador?',
    '¿Cómo acepto ser Conductor Fundador?',
    '¿Divoox me paga por las carreras invitadas?',
    '¿Cuántas carreras invitadas recibo?',
    '¿Qué es el aguinaldo del Conductor Fundador?',
    '¿Qué pasa si toco «Ahora no»?',
    '¿Cómo dejo de participar?',
  ],
  pasos: [
    'Abre Divoox Driver: en el inicio ves el aviso de Conductor Fundador.',
    'Lee lo que ganas, cómo funciona y las condiciones.',
    'Marca la casilla «Quiero ser Conductor Fundador» y toca «Aceptar».',
    'Conéctate como siempre: las carreras invitadas llegan como cualquier otra.',
    'Mira en la tarjeta cuántas llevas de 20 y tus puntos.',
  ],
  nota: 'Divoox no te paga dinero por las carreras invitadas. Si aceptas y después quieres salir, habla con tu Gerente de Zona.',
};

const CONDUCTOR_EN: Guia = {
  id: 'founding-driver-aguinaldo',
  titulo: `Founding Driver and ${N_EN}`,
  resumen:
    'In cities where Divoox invites you, you can become a Founding Driver: you accept it in Divoox Driver with the “I want to be a Founding Driver” box. You treat new customers to their first ride, earn your title and your points, and if you’re among the first to complete your 20 rides you get your aguinaldo (a December gift): 15 days with no Divoox fees.',
  explicacion: [
    `When ${N_EN} comes to your city, we send you a phone notification. When you open Divoox Driver, the home screen shows “Do you want to be a Founding Driver in your city?” with everything you get, how it works, and the conditions.`,
    'What you get: the Founding Driver title on your profile, with the green check your customers see, from your first promotion ride; 100 points for each one; when you complete 20 you move up to Founding Driver Bronze; and the first in your city to complete their 20, up to the number of awards shown, get their aguinaldo: 15 days with no Divoox fees, once.',
    'How it works: these are rides from new customers. You treat them to their first ride, up to 2 dollars; if it costs more, the customer pays you the difference in hand. Divoox doesn’t pay you money for these rides and charges you no commission on the treated part.',
    'You get at most 20 treated rides in total and 6 per day. You won’t know which ride is the treated one: it comes in like any other.',
    'To accept, check “I want to be a Founding Driver” and tap “Accept.” If you haven’t decided yet, tap “Not now”: the card stays on your home screen with “See the promotion” so you can accept whenever you want.',
    'If you accept before the promotion opens to customers in your city, you’re already a Founding Driver and treated rides start that day.',
    'The promotion runs for a limited time. If it ends before you complete your 20, you keep your title and your points, but the 15 fee-free days are only for those who win a Bronze award. If your aguinaldo already started, it runs in full.',
    'If you accept, you can’t leave on your own. If you later no longer want to take part, talk to your Zone Manager: they’ll ask Divoox to take you out of the program, and you keep what you already earned.',
  ],
  capturas: [
    foto(
      'driver-aviso',
      'en',
      'The Divoox Driver notice: “Do you want to be a Founding Driver in your city?”, what you get, how it works, the conditions, the “I want to be a Founding Driver” box checked, “Accept” and “Not now.”',
      'Read it all and accept with your check.',
    ),
    foto(
      'driver-avance',
      'en',
      'The Founding Driver card after accepting: the level, the treated rides out of 20, and the points, with the progress bar.',
      'Your progress toward Bronze and your aguinaldo.',
    ),
  ],
  preguntas: [
    'What is a Founding Driver?',
    'How do I accept being a Founding Driver?',
    'Does Divoox pay me for treated rides?',
    'How many treated rides do I get?',
    'What is the Founding Driver aguinaldo?',
    'What happens if I tap “Not now”?',
    'How do I stop taking part?',
  ],
  pasos: [
    'Open Divoox Driver: the home screen shows the Founding Driver notice.',
    'Read what you get, how it works, and the conditions.',
    'Check “I want to be a Founding Driver” and tap “Accept.”',
    'Go online as usual: treated rides come in like any other.',
    'Check the card to see how many of your 20 you’ve done and your points.',
  ],
  nota: 'Divoox doesn’t pay you money for treated rides. If you accept and later want to leave, talk to your Zone Manager.',
};

export const GUIAS_AGUINALDO: Record<Idioma, { cliente: Guia; conductor: Guia }> = {
  es: { cliente: CLIENTE_ES, conductor: CONDUCTOR_ES },
  en: { cliente: CLIENTE_EN, conductor: CONDUCTOR_EN },
};
