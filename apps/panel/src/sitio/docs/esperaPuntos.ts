import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-COBRA-POR-ESPERAR (14 dic 2026): el nombre comercial es «Cobra por esperar» / «Get paid to wait».
 * Regla: la decisión final de Richard (14 dic 2026). C-ESPERA-PUNTOS — Venezuela (viajes en dólares con
 * «Servicio Divoox»). Guía pública del pasajero, sección «Pedir»: cómo se ganan los puntos por esperar
 * al conductor y cómo pagan el Servicio Divoox. Lo del panel (la ficha del cliente) va en la ayuda
 * interna, nunca aquí.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-espera-puntos.mjs` con la app web del
 * cliente a 375 px contra el servidor local del recorrido, y las deja en
 * `docs/capturas-almacen/recorrido-puntos-<nombre>-<es|en>.webp` (servidas desde el almacén). En inglés, solo dólares y sin
 * ciudad (C-CAPTURAS-POR-IDIOMA).
 */
export const ESPERA_PUNTOS_PUBLICADA = true;

export const CAPTURAS_ESPERA_PUNTOS = [
  'espera',
  'no-te-vayas',
  'poco',
  'agotada',
  'dolar',
  'confirmar',
] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-puntos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_ESPERA_PUNTOS: Record<Idioma, Guia> = {
  es: {
    id: 'ride-wait-points',
    titulo: 'Cobra por esperar: si tu conductor tarda, tu espera paga tus próximos viajes',
    resumen:
      'Cobra por esperar: si tu conductor tarda más de diez minutos en llegar, cobras por esperar. Desde el minuto 11, cada minuto vale 2 centavos de dólar, hasta 20 centavos por viaje. Lo que ganas se va sumando de un viaje a otro y paga el Servicio Divoox de tus próximos viajes; el conductor siempre recibe su viaje completo.',
    explicacion: [
      'Cobra por esperar es la promoción de Divoox que premia tu espera. No se cobra en efectivo: lo que ganas paga el Servicio Divoox de tus próximos viajes.',
      'La espera cuenta desde que un conductor acepta tu viaje hasta que llega a buscarte. Mientras se busca conductor no cuenta. Los primeros 10 minutos no pagan: es lo que prometemos. Desde el minuto 11, cada minuto completo vale 2 centavos de dólar, hasta 10 minutos (20 centavos) por viaje.',
      'Lo que ganas se acumula entre viajes. Por ejemplo: en un viaje esperas 12 minutos y sumas 2 minutos (4 centavos); en otro esperas 13 y sumas 3 más. En total llevas 5 minutos, 10 centavos.',
      'Mientras tu conductor viene, la tarjeta verde «Cobra por esperar» te dice cuántos minutos lleva y desde qué minuto cobras. Debajo, el contador te muestra lo que llevas acumulado y cuántos minutos te faltan para tu próximo dólar, con una barra hacia 1, 2 y 3 dólares.',
      'Solo cuentan los viajes que terminan, con tu conductor en camino y tú en el punto de recogida. La espera que cuenta llega hasta un poco más de lo que se calculó que tardaría tu conductor al aceptar: si se detiene en el camino, eso no suma. Si cancelas, ese viaje no suma. Por eso, si tocas «Cancelar» mientras tu conductor va en camino, la app te pregunta antes si prefieres seguir esperando.',
      'Cada vez que juntas un dólar entero, la app te muestra una vez la tarjeta «¡Ganaste 1 dólar por esperar!» con tu saldo; la cierras con «Listo» y tu saldo sigue en tu cuenta.',
      'En tu próximo viaje, al confirmar, tu espera paga el Servicio Divoox sola: ves el viaje (lo cobra el conductor), el Servicio Divoox, la línea «Tu espera paga el servicio» y lo que pagas. Nunca paga el precio del viaje: tu conductor recibe siempre su viaje completo. Lo que sobra queda guardado.',
      'Cada ciudad tiene un monto para esta promoción cada mes. Cuando queda poco, la tarjeta te lo avisa; si se agota, la tarjeta te dice que la promoción de este mes ya se agotó en tu ciudad, y vuelve el mes siguiente. Lo que ya ganaste sigue en tu cuenta.',
      'Si usaste tu saldo en un viaje y ese viaje se cancela o no consigue conductor, vuelve a tu cuenta.',
    ],
    capturas: [
      foto(
        'espera',
        'es',
        'La pantalla de tu conductor en camino: un reloj que marca algo más de 12 minutos, la tarjeta verde «Cobra por esperar» con «Tu conductor lleva 12 minutos. Desde el minuto 11 cobras 2 centavos por minuto» y lo ganado en este viaje; debajo, el contador «Llevas 37 minutos = $0.74», «Te faltan 13 minutos para tu primer dólar» y la barra hacia $1, $2 y $3.',
        'Mientras tu conductor va en camino: cuánto lleva, lo que ganas y cuánto te falta para tu próximo dólar.',
      ),
      foto(
        'no-te-vayas',
        'es',
        'La ventana «¡Ya casi! No te vayas» que aparece al tocar Cancelar: dice que tu conductor ya va en camino, cuánto llevas ganado en esta espera y que lo pierdes si cancelas, con el botón rojo grande «Seguir esperando» y debajo «Sí, cancelar el viaje».',
        'Al tocar «Cancelar», la app te recuerda lo que perderías.',
      ),
      foto(
        'poco',
        'es',
        'La tarjeta verde «Cobra por esperar» con el aviso «Queda poco de Cobra por esperar este mes en tu ciudad», encima del contador de lo que llevas.',
        'Cuando queda poco del monto del mes en tu ciudad, la tarjeta te avisa.',
      ),
      foto(
        'agotada',
        'es',
        'Una tarjeta blanca «Cobra por esperar» que dice «Cobra por esperar ya se agotó este mes en tu ciudad. Vuelve el mes que viene.»',
        'Si se agota, te lo dice; lo que ya ganaste sigue en tu cuenta.',
      ),
      foto(
        'dolar',
        'es',
        'La tarjeta «¡Ganaste 1 dólar por esperar!»: una tarjeta roja y negra con el logo de Divoox, «$1» en grande y la etiqueta «Cobra por esperar»; debajo, tu saldo en minutos de espera y en dólares, para qué sirve y el botón rojo «Listo».',
        'Cuando juntas un dólar, la app te lo cuenta una vez.',
      ),
      foto(
        'confirmar',
        'es',
        'La confirmación del viaje: «Tienes … minutos de espera», y las líneas Viaje (lo cobra el conductor), Servicio Divoox, Tu espera paga el servicio (en verde, restando) y Pagas, en dólares y en bolívares; debajo, la tarjeta verde con lo que te queda.',
        'Antes de pedir: tu espera paga el Servicio Divoox y ves lo que te queda.',
      ),
    ],
    preguntas: [
      '¿Qué es Cobra por esperar?',
      '¿Cuánto cobro si mi conductor tarda?',
      '¿Desde qué minuto empiezo a cobrar por esperar?',
      '¿Me pagan en efectivo por esperar?',
      '¿Qué paga lo que gano por esperar?',
      '¿Pierdo lo ganado si cancelo el viaje?',
      '¿El conductor recibe menos si uso mi saldo de espera?',
      '¿Por qué dice que la promoción se agotó este mes?',
    ],
    pasos: [
      'Pide tu viaje como siempre. Cuando un conductor lo acepte, mira la tarjeta verde y el contador mientras viene.',
      'Si tarda más de 10 minutos, desde el minuto 11 cobras 2 centavos por minuto, hasta 20 centavos por viaje. Se suma a tu cuenta cuando el viaje termina.',
      'En tu próximo viaje, al confirmar, verás «Tu espera paga el servicio» y lo que pagas. No tienes que hacer nada: se usa solo.',
    ],
    nota: 'Lo ganado paga solo el Servicio Divoox, en las ciudades donde aparece esa línea; el precio del viaje es siempre del conductor. La tarjeta verde siempre muestra la regla de tu ciudad.',
  },
  en: {
    id: 'ride-wait-points',
    titulo: 'Get paid to wait: if your driver is late, your wait pays for your next rides',
    resumen:
      'Get paid to wait: if your driver takes more than ten minutes to arrive, you get paid to wait. From minute 11, each minute is worth 2 US cents, up to 20 cents per ride. What you earn adds up from ride to ride and pays the Divoox service fee on your next rides; your driver always gets the full fare.',
    explicacion: [
      'Get paid to wait is the Divoox promotion that rewards your wait. It is not paid in cash: what you earn pays the Divoox service fee on your next rides.',
      'The wait counts from the moment a driver accepts your ride until they arrive to pick you up. Nothing counts while we look for a driver. The first 10 minutes are not paid: that is our promise. From minute 11, each full minute is worth 2 US cents, up to 10 minutes (20 cents) per ride.',
      'What you earn adds up across rides. For example: on one ride you wait 12 minutes and earn 2 minutes (4 cents); on another you wait 13 and earn 3 more. In total you have 5 minutes, 10 cents.',
      'While your driver is on the way, the green card “Get paid to wait” shows how long they have taken and the minute you start earning. Below it, the counter shows what you have saved up and how many minutes until your next dollar, with a bar toward $1, $2 and $3.',
      'Only completed rides count, with your driver on the way and you at the pickup spot. The wait that counts goes up to a little more than the arrival time estimated when your driver accepted: if they stop along the way, that does not count. If you cancel, that ride earns nothing. That is why, if you tap “Cancel” while your driver is on the way, the app first asks if you would rather keep waiting.',
      'Each time you reach a full dollar, the app shows you the card “You earned $1 for waiting!” once, with your balance; close it with “Got it” and your balance stays in your account.',
      'On your next ride, at checkout, your wait pays the Divoox service fee automatically: you see the ride (paid to the driver), the Divoox service fee, the line “Your wait pays the service fee” and what you pay. It never pays the ride fare: your driver always gets the full fare. Anything left over stays saved.',
      'Each city has a monthly amount for this promotion. When it is almost used up, the card tells you; once it is used up, the card says the promotion is used up this month in your city, and it comes back next month. What you already earned stays in your account.',
      'If you used your balance on a ride and that ride is canceled or no driver is found, it goes back to your account.',
    ],
    capturas: [
      foto(
        'espera',
        'en',
        'The driver-on-the-way screen: a clock showing just over 12 minutes, the green card “Get paid to wait” with “Your driver has taken 12 minutes. From minute 11 you earn 2 cents per minute” and what this ride has earned; below, the counter “You have 37 minutes = $0.74”, “13 more minutes to your first dollar” and the bar toward $1, $2 and $3.',
        'While your driver is on the way: how long they have taken, what you earn and how far you are from your next dollar.',
      ),
      foto(
        'no-te-vayas',
        'en',
        'The “Almost there! Don’t go” window that opens when you tap Cancel: it says your driver is already on the way, what this wait has earned and that you lose it if you cancel, with the large red “Keep waiting” button and “Yes, cancel the ride” below.',
        'When you tap “Cancel”, the app reminds you of what you would lose.',
      ),
      foto(
        'poco',
        'en',
        'The green card “Get paid to wait” with the notice “Get paid to wait is almost used up this month in your city”, above the counter of what you have saved up.',
        'When your city’s monthly amount is almost used up, the card tells you.',
      ),
      foto(
        'agotada',
        'en',
        'A white “Get paid to wait” card that says “Get paid to wait is used up this month in your city. It comes back next month.”',
        'Once it is used up, the card says so; what you already earned stays in your account.',
      ),
      foto(
        'dolar',
        'en',
        'The “You earned $1 for waiting!” card: a red and black card with the Divoox logo, a large “$1” and the label “Get paid to wait”; below, your balance in minutes of waiting and in dollars, what it pays for and the red “Got it” button.',
        'When you reach a dollar, the app tells you once.',
      ),
      foto(
        'confirmar',
        'en',
        'Ride checkout: “You have … minutes of waiting”, and the lines Ride (paid to the driver), Divoox service fee, Your wait pays the service fee (in green, subtracted) and You pay, in US dollars; below, the green card with what you have left.',
        'Before you request: your wait pays the Divoox service fee and you see what you have left.',
      ),
    ],
    preguntas: [
      'What is Get paid to wait?',
      'How much do I earn if my driver is late?',
      'From which minute do I start earning for waiting?',
      'Am I paid in cash for waiting?',
      'What does my waiting balance pay for?',
      'Do I lose what I earned if I cancel the ride?',
      'Does my driver get less if I use my waiting balance?',
      'Why does it say the promotion is used up this month?',
    ],
    pasos: [
      'Request your ride as usual. Once a driver accepts it, check the green card and the counter while they come.',
      'If they take more than 10 minutes, from minute 11 you earn 2 cents per minute, up to 20 cents per ride. It is added to your account when the ride is completed.',
      'On your next ride, at checkout, you will see “Your wait pays the service fee” and what you pay. You do not need to do anything: it is used automatically.',
    ],
    nota: 'What you earn only pays the Divoox service fee, in cities where that line appears; the ride fare always goes to your driver. The green card always shows your city’s rule.',
  },
};
