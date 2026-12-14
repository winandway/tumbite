import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026, Richard por Gerencia) — las guías públicas para
 * conductores, en español e inglés: «Racha Divoox» (centavos de descuento en la comisión por estar
 * conectado) y «Premios de rango» (la escalera de rangos con sus premios). La racha nunca habla de
 * «puntos» (los puntos son los del rango y no se mezclan). Sin ciudades, sin el panel de operaciones
 * (C-DOCS-SIN-INTERNO). Los números son los de fábrica; cada ciudad puede tener los suyos, y Driver
 * siempre muestra los de tu ciudad. Las capturas las toma `scripts/recorrido/capturas-racha.mjs`
 * (español con una ciudad de Venezuela, inglés con una de Estados Unidos).
 */
export const CAPTURAS_RACHA = ['tarjeta', 'cuenta-regresiva', 'historial', 'rangos'] as const;

const foto = (
  nombre: (typeof CAPTURAS_RACHA)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({ src: `/docs/racha-${nombre}-${idioma}.webp`, alt, pie });

const RACHA_ES: Guia = {
  id: 'divoox-streak',
  titulo: 'Racha Divoox: conéctate y paga menos comisión',
  resumen:
    'Cada hora que pasas conectado en tu ciudad te da centavos de descuento en la comisión de Divoox de tus próximos viajes. Los días seguidos suben tu multiplicador. No es efectivo ni se retira: se descuenta solo de la comisión.',
  explicacion: [
    'En el inicio de Divoox Driver ves tu Racha Divoox: la llamita con tus días seguidos, los siete círculos de la semana, tus horas de hoy y, en grande, «Hoy llevas … centavos de descuento».',
    'Cada hora conectado dentro de tu ciudad te da 1 centavo de descuento, contado por minutos. Una hora no cuenta si en ella rechazaste o dejaste vencer más de la mitad de las ofertas que te llegaron.',
    'Con 4 horas válidas el día cuenta para tu racha y lo de ese día queda guardado. Tu multiplicador sube con los días seguidos: ×1 los días 1 y 2, ×1,2 los días 3 y 4, ×1,5 los días 5 y 6 y ×2 desde el día 7.',
    'Bonos: 2 centavos al llegar a 3 días, 5 centavos a los 7 días y 30 centavos a los 30 días.',
    'Al completar 7 días ganas un día de descanso protegido: si un día no llegas a las 4 horas, tu racha no se rompe y se gasta el descanso. Sin descanso guardado, un día sin las 4 horas pone tu racha en cero; lo que ya ganaste no se pierde.',
    'Si te desconectas tú o cierras la app, tienes 25 minutos para volver. A los 15 minutos te llega un aviso al celular y en el inicio ves la cuenta regresiva en rojo. Si no vuelves a tiempo, pierdes los centavos de ese día (tus horas siguen contando para la racha). Si se cae la señal o el sistema te desconecta, no pierdes nada.',
    'Tu descuento se usa solo: en cada viaje que termines paga hasta el 50 % de la comisión de Divoox de ese viaje. No es efectivo, no se retira y vence a los 60 días.',
    'Estos son los números de fábrica. Tu ciudad puede tener los suyos: Driver siempre te muestra los que valen para ti en «Cómo funciona», dentro de tu Racha Divoox.',
  ],
  capturas: [
    foto(
      'tarjeta',
      'es',
      'La tarjeta Racha Divoox en el inicio de Divoox Driver: la llamita con los días seguidos, el multiplicador, los siete círculos de la semana, las horas de hoy y «Hoy llevas … centavos de descuento».',
      'Tu racha en el inicio de Divoox Driver.',
    ),
    foto(
      'cuenta-regresiva',
      'es',
      'El aviso rojo del inicio cuando te desconectaste: «Vuelve en …» con la cuenta regresiva, para no perder lo de hoy.',
      'Si te desconectas tú, la cuenta regresiva te dice cuánto te queda para volver.',
    ),
    foto(
      'historial',
      'es',
      'La pantalla de tu Racha Divoox: el descuento que tienes para usar, la semana, cómo funciona con los números de tu ciudad y tus días con sus centavos.',
      'Tu historial: cuánto tienes, cómo funciona y cada día.',
    ),
  ],
  preguntas: [
    '¿Qué es la Racha Divoox?',
    '¿Cuántas horas necesito para que el día cuente?',
    '¿Qué pasa si me desconecto?',
    '¿Qué pasa si se me cae la señal?',
    '¿Puedo retirar mi descuento en efectivo?',
    '¿Cuándo vence mi descuento?',
  ],
  pasos: [
    'Abre Divoox Driver y conéctate como siempre, dentro de tu ciudad.',
    'Mira tu Racha Divoox en el inicio: tus horas de hoy y los centavos que llevas.',
    'Acepta tus ofertas: una hora con más de la mitad rechazadas no cuenta.',
    'Llega a 4 horas para que el día cuente y quede guardado.',
    'Si te desconectas, vuelve antes de que termine la cuenta regresiva.',
    'Toca la tarjeta para ver tu historial y cómo funciona en tu ciudad.',
  ],
  nota: 'La racha es aparte de tus puntos de rango: no se mezclan.',
};

const RACHA_EN: Guia = {
  id: 'divoox-streak',
  titulo: 'Divoox Streak: stay online and pay a lower fee',
  resumen:
    'Every hour you spend online in your city gives you cents off the Divoox fee on your next rides. Days in a row raise your multiplier. It isn’t cash and can’t be withdrawn: it only comes off the fee.',
  explicacion: [
    'On the Divoox Driver home screen you see your Divoox Streak: the flame with your days in a row, the seven circles of the week, your hours today and, in large type, “Today you have …¢ off.”',
    'Every hour online inside your city gives you 1 cent off, counted by the minute. An hour doesn’t count if you declined or let expire more than half of the offers you got in it.',
    'With 4 valid hours, the day counts for your streak and that day’s discount is saved. Your multiplier grows with days in a row: ×1 on days 1 and 2, ×1.2 on days 3 and 4, ×1.5 on days 5 and 6 and ×2 from day 7.',
    'Bonuses: 2 cents when you reach 3 days, 5 cents at 7 days and 30 cents at 30 days.',
    'When you complete 7 days you earn a protected rest day: if one day you don’t reach 4 hours, your streak doesn’t break and the rest day is used. With no rest day saved, a day without 4 hours sets your streak back to zero; what you already earned isn’t lost.',
    'If you go offline yourself or close the app, you have 25 minutes to come back. At 15 minutes you get a phone alert and the home screen shows a red countdown. If you don’t come back in time, you lose that day’s cents (your hours still count for the streak). If your signal drops or the system takes you offline, you lose nothing.',
    'Your discount is applied automatically: on every ride you complete it pays up to 50% of the Divoox fee for that ride. It isn’t cash, it can’t be withdrawn and it expires after 60 days.',
    'These are the default numbers. Your city may have its own: Divoox Driver always shows the ones that apply to you in “How it works,” inside your Divoox Streak.',
  ],
  capturas: [
    foto(
      'tarjeta',
      'en',
      'The Divoox Streak card on the Divoox Driver home screen: the flame with the days in a row, the multiplier, the seven circles of the week, today’s hours and “Today you have …¢ off.”',
      'Your streak on the Divoox Driver home screen.',
    ),
    foto(
      'cuenta-regresiva',
      'en',
      'The red notice on the home screen after you went offline: “Come back in …” with the countdown, so you don’t lose today’s discount.',
      'If you go offline yourself, the countdown shows how long you have to come back.',
    ),
    foto(
      'historial',
      'en',
      'Your Divoox Streak screen: the discount you have to use, the week, how it works with your city’s numbers and your days with their cents.',
      'Your history: how much you have, how it works and each day.',
    ),
  ],
  preguntas: [
    'What is the Divoox Streak?',
    'How many hours do I need for the day to count?',
    'What happens if I go offline?',
    'What happens if my signal drops?',
    'Can I withdraw my discount as cash?',
    'When does my discount expire?',
  ],
  pasos: [
    'Open Divoox Driver and go online as usual, inside your city.',
    'Check your Divoox Streak on the home screen: your hours today and the cents you have.',
    'Accept your offers: an hour with more than half declined doesn’t count.',
    'Reach 4 hours so the day counts and is saved.',
    'If you go offline, come back before the countdown ends.',
    'Tap the card to see your history and how it works in your city.',
  ],
  nota: 'The streak is separate from your rank points: they don’t mix.',
};

const RANGOS_ES: Guia = {
  id: 'rank-rewards',
  titulo: 'Premios de rango: tu escalera de premios',
  resumen:
    'En «Cuenta», «Premios de rango» te muestra todos los rangos, del primero al último, con el premio de cada uno. Los que ganaste llevan su chulito y el siguiente se llena en verde con los puntos que te faltan.',
  explicacion: [
    'Ganas puntos de rango con tus viajes: cada viaje suma según la comisión de Divoox que pagas.',
    'La escalera muestra cada rango con sus puntos y su premio. El premio que ves es el que rige hoy para los conductores.',
    'Los rangos que ya ganaste llevan un chulito verde. El siguiente se va llenando en verde y dice «Te faltan … puntos». Los demás quedan en gris hasta que llegues.',
    'En el inicio ves una tarjeta corta con tu próximo rango; tócala para abrir la escalera completa.',
  ],
  capturas: [
    foto(
      'rangos',
      'es',
      'La escalera de «Premios de rango» en Divoox Driver: los rangos ganados con chulito, el siguiente con la barra verde y «Te faltan … puntos», y los demás en gris, cada uno con su premio.',
      'Todos tus rangos y cuánto te falta para el siguiente.',
    ),
  ],
  preguntas: [
    '¿Cómo gano puntos de rango?',
    '¿Cuánto me falta para mi próximo premio?',
    '¿Dónde veo todos los rangos?',
  ],
  pasos: [
    'Abre Divoox Driver y toca «Cuenta».',
    'Toca «Premios de rango».',
    'Mira el rango que sigue: la barra verde y los puntos que te faltan.',
  ],
};

const RANGOS_EN: Guia = {
  id: 'rank-rewards',
  titulo: 'Rank rewards: your rewards ladder',
  resumen:
    'In “Account,” “Rank rewards” shows every rank, from the first to the last, with the reward for each one. The ones you earned have a check mark and the next one fills in green with the points you still need.',
  explicacion: [
    'You earn rank points with your rides: each ride adds points based on the Divoox fee you pay.',
    'The ladder shows each rank with its points and its reward. The reward you see is the one in effect for drivers today.',
    'Ranks you already earned have a green check mark. The next one fills in green and says “… points to go.” The rest stay gray until you get there.',
    'On the home screen you see a short card with your next rank; tap it to open the full ladder.',
  ],
  capturas: [
    foto(
      'rangos',
      'en',
      'The “Rank rewards” ladder in Divoox Driver: earned ranks with a check mark, the next one with the green bar and “… points to go,” and the rest in gray, each with its reward.',
      'All your ranks and how much you need for the next one.',
    ),
  ],
  preguntas: [
    'How do I earn rank points?',
    'How many points do I need for my next reward?',
    'Where do I see all the ranks?',
  ],
  pasos: [
    'Open Divoox Driver and tap “Account.”',
    'Tap “Rank rewards.”',
    'Look at the next rank: the green bar and the points you still need.',
  ],
};

export const GUIAS_RACHA = {
  es: { racha: RACHA_ES, rangos: RANGOS_ES },
  en: { racha: RACHA_EN, rangos: RANGOS_EN },
} as const;
