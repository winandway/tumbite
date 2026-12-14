import { HITOS_PUNTOS, type Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026, Richard por Gerencia) — las guías públicas para
 * conductores, en español e inglés. Desde el 14 dic (orden de Richard por Gerencia) es UNA sola guía con
 * dos partes y su enlace fijo, la del video: la Racha (centavos de descuento en la comisión por estar
 * conectado) y los Rangos (la escalera de Bronce a Corona con su premio en dólares). Los premios son
 * los de `HITOS_PUNTOS` (producción no los cambió: `puntos_premios` vacía el 14 dic). La racha nunca habla de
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

export const ID_GUIA_RACHA = 'streak-and-rank-rewards';

/** «2.000 puntos · 20 US$» o «2,000 points · $20», sacado de la escalera real. */
const escalon = (h: (typeof HITOS_PUNTOS)[number], idioma: Idioma) => {
  const usd = h.premioCentavos / 100;
  return idioma === 'es'
    ? `${h.es}: ${h.puntos.toLocaleString('es-VE')} puntos, premio de ${usd.toLocaleString('es-VE')} US$`
    : `${h.en}: ${h.puntos.toLocaleString('en-US')} points, $${usd.toLocaleString('en-US')} reward`;
};

const GUIA_ES: Guia = {
  id: ID_GUIA_RACHA,
  titulo: 'Racha Divoox y premios de rango: gana por estar conectado y por tus viajes',
  resumen:
    'La racha te baja la comisión; el rango te da premios en dólares. Son dos cosas distintas que corren al mismo tiempo en Divoox Driver: la racha premia las horas que pasas conectado y el rango premia tus viajes.',
  explicacion: [
    'Parte 1 · Tu Racha Divoox: mientras más te conectas, menos comisión pagas.',
    'En el inicio de Divoox Driver ves tu racha: la llamita con tus días seguidos, los siete círculos de la semana, tus horas de hoy y, en grande, «Hoy llevas … centavos de descuento».',
    'Cada hora conectado dentro de tu ciudad te da 1 centavo de descuento, contado por minutos. Una hora no cuenta si en ella rechazaste o dejaste vencer más de la mitad de las ofertas que te llegaron.',
    'Con 4 horas válidas el día cuenta para tu racha y lo de ese día queda guardado. Tu multiplicador sube con los días seguidos: ×1 los días 1 y 2, ×1,2 los días 3 y 4, ×1,5 los días 5 y 6 y ×2 desde el día 7. Bonos: 2 centavos al llegar a 3 días, 5 centavos a los 7 días y 30 centavos a los 30 días.',
    'Si te desconectas tú o cierras la app, tienes 25 minutos para volver. A los 15 minutos te llega un aviso al celular y en el inicio ves la cuenta regresiva en rojo. Si no vuelves a tiempo, pierdes los centavos de ese día (tus horas siguen contando para la racha). Si se cae la señal o el sistema te desconecta, no pierdes nada.',
    'Qué rompe tu racha: un día sin las 4 horas. Al completar 7 días ganas un día de descanso protegido: ese día no llegas y tu racha sigue. Sin descanso guardado, la racha vuelve a cero; lo que ya ganaste no se pierde.',
    'Tu descuento se usa solo: en cada viaje que termines paga hasta el 50 % de la comisión de Divoox de ese viaje. No es efectivo, no se retira y vence a los 60 días.',
    'Parte 2 · Tu rango: mientras más viajas, más premios en dólares.',
    'Cada viaje o entrega terminada te suma puntos de rango: un punto por cada 0,10 US$ que gana Divoox en ese viaje. Con los puntos subes de rango, de Bronce a Corona:',
    ...HITOS_PUNTOS.map((h) => `${escalon(h, 'es')}.`),
    'Cada premio se gana una sola vez y llega a tu billetera 14 días después de llegar al rango, si tu puntaje de calidad está al día: 63 o más para Bronce y Plata, 77 o más para Oro y Platino, y 85 o más desde Diamante. Cada ciudad tiene premios disponibles cada mes; si los del mes ya se entregaron, el tuyo queda en espera hasta que haya cupo.',
    'En «Cuenta», «Premios de rango» te muestra la escalera completa: los rangos ganados con su chulito, el siguiente llenándose en verde con «Te faltan … puntos» y el resto en gris.',
    'Estos son los números de hoy. Tu ciudad puede tener los suyos: Divoox Driver siempre te muestra los que valen para ti.',
  ],
  capturas: [
    foto(
      'tarjeta',
      'es',
      'La tarjeta Racha Divoox en el inicio de Divoox Driver: la llamita con los días seguidos, el multiplicador, los siete círculos de la semana, las horas de hoy y «Hoy llevas … centavos de descuento».',
      'Parte 1: tu racha en el inicio de Divoox Driver.',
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
    foto(
      'rangos',
      'es',
      'La escalera de «Premios de rango» en Divoox Driver: los rangos ganados con chulito, el siguiente con la barra verde y «Te faltan … puntos», y los demás en gris, cada uno con su premio.',
      'Parte 2: todos tus rangos, su premio y cuánto te falta para el siguiente.',
    ),
  ],
  preguntas: [
    '¿Qué diferencia hay entre la racha y el rango?',
    '¿Qué es la Racha Divoox?',
    '¿Cuántas horas necesito para que el día cuente?',
    '¿Qué pasa si me desconecto?',
    '¿Qué pasa si se me cae la señal?',
    '¿Puedo retirar mi descuento de la racha en efectivo?',
    '¿Cómo gano puntos de rango?',
    '¿Cuánto paga cada rango?',
    '¿Cuándo me llega el premio de mi rango?',
  ],
  pasos: [
    'Abre Divoox Driver y conéctate como siempre, dentro de tu ciudad.',
    'Mira tu Racha Divoox en el inicio: tus horas de hoy y los centavos que llevas.',
    'Acepta tus ofertas y llega a 4 horas para que el día cuente.',
    'Si te desconectas, vuelve antes de que termine la cuenta regresiva.',
    'Toca la tarjeta de la racha para ver tu historial y cómo funciona en tu ciudad.',
    'Toca «Cuenta» y luego «Premios de rango» para ver tus puntos, tu próximo rango y su premio.',
  ],
  nota: 'La racha y el rango no se mezclan: la racha se usa solo como descuento en la comisión; el premio del rango llega en dólares a tu billetera.',
};

const GUIA_EN: Guia = {
  id: ID_GUIA_RACHA,
  titulo: 'Divoox Streak and rank rewards: earn for staying online and for your rides',
  resumen:
    'Your streak lowers your fee; your rank gives you rewards in dollars. They are two different things that run at the same time in Divoox Driver: the streak rewards the hours you stay online and the rank rewards your rides.',
  explicacion: [
    'Part 1 · Your Divoox Streak: the more you stay online, the lower your fee.',
    'On the Divoox Driver home screen you see your streak: the flame with your days in a row, the seven circles of the week, your hours today and, in large type, “Today you have …¢ off.”',
    'Every hour online inside your city gives you 1 cent off, counted by the minute. An hour doesn’t count if you declined or let expire more than half of the offers you got in it.',
    'With 4 valid hours, the day counts for your streak and that day’s discount is saved. Your multiplier grows with days in a row: ×1 on days 1 and 2, ×1.2 on days 3 and 4, ×1.5 on days 5 and 6 and ×2 from day 7. Bonuses: 2 cents when you reach 3 days, 5 cents at 7 days and 30 cents at 30 days.',
    'If you go offline yourself or close the app, you have 25 minutes to come back. At 15 minutes you get a phone alert and the home screen shows a red countdown. If you don’t come back in time, you lose that day’s cents (your hours still count for the streak). If your signal drops or the system takes you offline, you lose nothing.',
    'What breaks your streak: a day without 4 hours. When you complete 7 days you earn a protected rest day: you can miss that day and your streak keeps going. With no rest day saved, the streak goes back to zero; what you already earned isn’t lost.',
    'Your discount is applied automatically: on every ride you complete it pays up to 50% of the Divoox fee for that ride. It isn’t cash, it can’t be withdrawn and it expires after 60 days.',
    'Part 2 · Your rank: the more you drive, the bigger your dollar rewards.',
    'Every completed ride or delivery adds rank points: one point for every $0.10 Divoox earns on that ride. Your points move you up the ranks, from Bronze to Crown:',
    ...HITOS_PUNTOS.map((h) => `${escalon(h, 'en')}.`),
    'Each reward is earned once and reaches your wallet 14 days after you reach the rank, as long as your quality score is in good standing: 63 or more for Bronze and Silver, 77 or more for Gold and Platinum, and 85 or more from Diamond. Each city has rewards available every month; if this month’s are already given out, yours waits until there is room.',
    'In “Account,” “Rank rewards” shows the full ladder: the ranks you earned with a check mark, the next one filling in green with “… points to go” and the rest in gray.',
    'These are today’s numbers. Your city may have its own: Divoox Driver always shows the ones that apply to you.',
  ],
  capturas: [
    foto(
      'tarjeta',
      'en',
      'The Divoox Streak card on the Divoox Driver home screen: the flame with the days in a row, the multiplier, the seven circles of the week, today’s hours and “Today you have …¢ off.”',
      'Part 1: your streak on the Divoox Driver home screen.',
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
    foto(
      'rangos',
      'en',
      'The “Rank rewards” ladder in Divoox Driver: earned ranks with a check mark, the next one with the green bar and “… points to go,” and the rest in gray, each with its reward.',
      'Part 2: all your ranks, their rewards and how much you need for the next one.',
    ),
  ],
  preguntas: [
    'What’s the difference between the streak and the rank?',
    'What is the Divoox Streak?',
    'How many hours do I need for the day to count?',
    'What happens if I go offline?',
    'What happens if my signal drops?',
    'Can I withdraw my streak discount as cash?',
    'How do I earn rank points?',
    'How much does each rank pay?',
    'When do I get my rank reward?',
  ],
  pasos: [
    'Open Divoox Driver and go online as usual, inside your city.',
    'Check your Divoox Streak on the home screen: your hours today and the cents you have.',
    'Accept your offers and reach 4 hours so the day counts.',
    'If you go offline, come back before the countdown ends.',
    'Tap the streak card to see your history and how it works in your city.',
    'Tap “Account,” then “Rank rewards” to see your points, your next rank and its reward.',
  ],
  nota: 'The streak and the rank don’t mix: the streak is only used as a discount on the fee; the rank reward reaches your wallet in dollars.',
};

export const GUIAS_RACHA = { es: GUIA_ES, en: GUIA_EN } as const;
