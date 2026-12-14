import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-COBRA-POR-ESPERAR (14 dic 2026): el nombre comercial es «Cobra por esperar» / «Get paid to wait».
 * C-ESPERA-PUNTOS (13 dic 2026, regla aprobada por Richard) — Venezuela (viajes en dólares con
 * «Servicio Divoox»). Guía pública del pasajero, sección «Pedir»: cómo se ganan los puntos por esperar
 * al conductor y cómo pagan el Servicio Divoox. Lo del panel (la ficha del cliente) va en la ayuda
 * interna, nunca aquí.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-espera-puntos.mjs` con la app web del
 * cliente a 375 px contra el servidor local del recorrido, y las deja en
 * `apps/panel/public/docs/recorrido-puntos-<nombre>-<es|en>.webp`. En inglés, solo dólares y sin
 * ciudad (C-CAPTURAS-POR-IDIOMA).
 */
export const ESPERA_PUNTOS_PUBLICADA = true;

export const CAPTURAS_ESPERA_PUNTOS = ['espera', 'no-te-vayas', 'dolar', 'confirmar'] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-puntos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_ESPERA_PUNTOS: Record<Idioma, Guia> = {
  es: {
    id: 'ride-wait-points',
    titulo: 'Cobra por esperar: tu espera paga tus próximos viajes',
    resumen:
      'Cobra por esperar: desde el minuto tres, cada minuto suma. Diez minutos, un dólar. Desde que tu conductor acepta el viaje hasta que llega a buscarte, ganas puntos por cada minuto de espera, y esos puntos pagan el Servicio Divoox en tus próximos viajes; el conductor siempre recibe su viaje completo.',
    explicacion: [
      'Cobra por esperar es la promoción de Divoox que premia tu espera. No se cobra en efectivo: cobras en puntos, y los puntos pagan el Servicio Divoox de tus próximos viajes.',
      'Cuando un conductor acepta tu viaje, la app te muestra cuánto llevas esperando a que llegue a buscarte. Mientras se busca conductor no cuenta nada. Los primeros minutos no suman puntos; después ganas puntos por cada minuto completo de espera, hasta un tope por viaje. Los números exactos los ves en la tarjeta verde, porque dependen de la promoción de tu ciudad. Con la promoción de siempre: desde el minuto tres, cada minuto suma un punto, hasta 10 por viaje, y diez puntos valen un dólar. La espera que cuenta llega hasta un poco más de lo que se calculó que tardaría tu conductor al aceptar: si se detiene en el camino, eso no suma.',
      'Mientras tu conductor viene, la tarjeta verde «Cobra por esperar» te dice cuántos puntos llevas y cuánto falta para el siguiente. Antes de que empiecen a contar, te dice en qué minuto empiezan.',
      'Los puntos se suman a tu cuenta cuando el viaje termina. Cada vez que juntas un dólar entero en puntos, la app te muestra una vez la tarjeta «¡Ganaste 1 dólar por esperar!» con tu saldo; la cierras con «Listo» y tus puntos siguen en tu cuenta. Si cancelas el viaje o no se consigue conductor, ese viaje no suma puntos. Por eso, si tocas «Cancelar» mientras tu conductor va en camino, la app te pregunta antes si prefieres seguir esperando.',
      'La tarjeta te dice cuánto valen tus puntos (por ejemplo, 10 puntos = 1 dólar), y cada punto guarda el valor con que lo ganaste. En tu próximo viaje, al confirmar, tus puntos pagan el Servicio Divoox solos: ves el viaje (lo cobra el conductor), el Servicio Divoox, la línea «Tus puntos pagan el servicio» y lo que pagas. Si te alcanza, el servicio queda en cero.',
      'Los puntos solo pagan el Servicio Divoox, nunca el precio del viaje: tu conductor recibe siempre su viaje completo. Los puntos que sobran quedan guardados para tus siguientes viajes.',
      'Si usaste puntos en un viaje y ese viaje se cancela o no consigue conductor, los puntos vuelven a tu cuenta.',
    ],
    capturas: [
      foto(
        'espera',
        'es',
        'La pantalla de tu conductor en camino: un reloj que marca algo más de 4 minutos, una barra verde hacia el siguiente punto y la tarjeta verde «Cobra por esperar», con la línea «Desde el minuto tres, cada minuto suma. Diez minutos, un dólar» y 2 puntos ganados.',
        'Mientras tu conductor va en camino: el reloj, tus puntos y cuánto falta para el siguiente.',
      ),
      foto(
        'no-te-vayas',
        'es',
        'La ventana «¡Ya casi! No te vayas» que aparece al tocar Cancelar: dice cuántos puntos llevas y que se pierden si cancelas, con el botón rojo grande «Seguir esperando» y debajo «Sí, cancelar el viaje».',
        'Al tocar «Cancelar», la app te recuerda los puntos que perderías.',
      ),
      foto(
        'dolar',
        'es',
        'La tarjeta «¡Ganaste 1 dólar por esperar!»: una tarjeta roja y negra con el logo de Divoox, «$1» en grande y la etiqueta «Cobra por esperar»; debajo, «Tu saldo: 18 puntos ($1.80)», para qué sirven y el botón rojo «Listo».',
        'Cuando juntas un dólar en puntos, la app te lo cuenta una vez.',
      ),
      foto(
        'confirmar',
        'es',
        'La confirmación del viaje: «Tienes 18 puntos», y las líneas Viaje (lo cobra el conductor), Servicio Divoox, Tus puntos pagan el servicio (en verde, restando) y Pagas, en dólares y en bolívares; debajo, la tarjeta verde con los puntos que te quedan.',
        'Antes de pedir: tus puntos pagan el Servicio Divoox y ves lo que te queda.',
      ),
    ],
    preguntas: [
      '¿Qué es Cobra por esperar?',
      '¿Cómo gano puntos por esperar a mi conductor?',
      '¿Cuánto valen los puntos de Cobra por esperar?',
      '¿Me pagan en efectivo por esperar?',
      '¿Qué pagan mis puntos?',
      '¿Pierdo mis puntos si cancelo el viaje?',
      '¿El conductor recibe menos si uso mis puntos?',
    ],
    pasos: [
      'Pide tu viaje como siempre. Cuando un conductor lo acepte, mira el reloj y la tarjeta verde con tus puntos mientras viene.',
      'Pasados los primeros minutos, ganas puntos por cada minuto completo, hasta el tope del viaje. Se suman al terminar el viaje.',
      'En tu próximo viaje, al confirmar, verás «Tus puntos pagan el servicio» y lo que pagas. No tienes que hacer nada: se usan solos.',
    ],
    nota: 'Cuánto ganas y cuánto valen tus puntos depende de la promoción de tu ciudad, y lo ves siempre en la tarjeta verde. Los puntos pagan solo el Servicio Divoox, en las ciudades donde aparece esa línea; el precio del viaje es siempre del conductor.',
  },
  en: {
    id: 'ride-wait-points',
    titulo: 'Get paid to wait: your wait pays for your next rides',
    resumen:
      'Get paid to wait: from minute three, every minute counts. Ten minutes, one dollar. From the moment your driver accepts the ride until they arrive to pick you up, you earn points for every minute you wait, and those points pay the Divoox service fee on your next rides; your driver always gets the full fare.',
    explicacion: [
      'Get paid to wait is the Divoox promotion that rewards your wait. It is not paid in cash: you are paid in points, and the points pay the Divoox service fee on your next rides.',
      'When a driver accepts your ride, the app shows how long you have been waiting for them to arrive. Nothing counts while we look for a driver. The first few minutes do not earn points; after that you earn points for each full minute you wait, up to a cap per ride. The green card shows the exact numbers, since they depend on your city’s promotion. With the standard promotion: from minute three, every minute earns one point, up to 10 per ride, and ten points are worth one dollar. The wait that counts goes up to a little more than the arrival time estimated when your driver accepted: if they stop along the way, that does not count.',
      'While your driver is on the way, the green card “Get paid to wait” shows how many points you have and how long until the next one. Before points start, it tells you at which minute they begin.',
      'Points are added to your account when the ride is completed. Each time you reach a full dollar in points, the app shows you the card “You earned $1 for waiting!” once, with your balance; close it with “Got it” and your points stay in your account. If you cancel the ride or no driver is found, that ride earns no points. That is why, if you tap “Cancel” while your driver is on the way, the app first asks if you would rather keep waiting.',
      'The card shows what your points are worth (for example, 10 points = USD 1), and each point keeps the value it was earned with. On your next ride, at checkout, your points pay the Divoox service fee automatically: you see the ride (paid to the driver), the Divoox service fee, the line “Your points pay the service fee” and what you pay. If you have enough, the fee goes to zero.',
      'Points only pay the Divoox service fee, never the ride fare: your driver always gets the full fare. Any points left over stay saved for your next rides.',
      'If you used points on a ride and that ride is canceled or no driver is found, the points go back to your account.',
    ],
    capturas: [
      foto(
        'espera',
        'en',
        'The driver-on-the-way screen: a clock showing just over 4 minutes, a green bar toward the next point and the green card “Get paid to wait”, with the line “From minute three, every minute counts. Ten minutes, one dollar” and 2 points earned.',
        'While your driver is on the way: the clock, your points and how long until the next one.',
      ),
      foto(
        'no-te-vayas',
        'en',
        'The “Almost there! Don’t go” window that opens when you tap Cancel: it shows how many points you have and that you lose them if you cancel, with the large red “Keep waiting” button and “Yes, cancel the ride” below.',
        'When you tap “Cancel”, the app reminds you of the points you would lose.',
      ),
      foto(
        'dolar',
        'en',
        'The “You earned $1 for waiting!” card: a red and black card with the Divoox logo, a large “$1” and the label “Get paid to wait”; below, “Your balance: 18 points ($1.80)”, what they pay for and the red “Got it” button.',
        'When you reach a dollar in points, the app tells you once.',
      ),
      foto(
        'confirmar',
        'en',
        'Ride checkout: “You have 18 points”, and the lines Ride (paid to the driver), Divoox service fee, Your points pay the service fee (in green, subtracted) and You pay, in US dollars; below, the green card with the points you have left.',
        'Before you request: your points pay the Divoox service fee and you see what you have left.',
      ),
    ],
    preguntas: [
      'What is Get paid to wait?',
      'How do I earn points while waiting for my driver?',
      'How much are Get paid to wait points worth?',
      'Am I paid in cash for waiting?',
      'What do my points pay for?',
      'Do I lose my points if I cancel the ride?',
      'Does my driver get less if I use my points?',
    ],
    pasos: [
      'Request your ride as usual. Once a driver accepts it, check the clock and the green card with your points while they come.',
      'After the first few minutes, you earn points for each full minute, up to the ride’s cap. They are added when the ride is completed.',
      'On your next ride, at checkout, you will see “Your points pay the service fee” and what you pay. You do not need to do anything: they are used automatically.',
    ],
    nota: 'How much you earn and what your points are worth depend on your city’s promotion, and the green card always shows it. Points only pay the Divoox service fee, in cities where that line appears; the ride fare always goes to your driver.',
  },
};
