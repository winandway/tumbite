import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes) — todos los países, Moto y Carro. Las guías
 * públicas «Tu recibo de viaje» (pasajero, sección «Para pedir») y «Entrega el recibo a tu pasajero»
 * (conductor, sección «Repartidores»), en español e inglés. Sin ciudades ni datos reales.
 *
 * Las capturas son las de la app web real (Divoox, Driver y la página del recibo) con un viaje de
 * ejemplo neutro: las toma el candado visual en la nube (`e2e/visual/candadoVisual.spec.ts`, celular
 * de 375) y `scripts/docs/capturas-recibo-viaje.mjs` las convierte a
 * `docs/capturas-almacen/recorrido-recibo-viaje-<nombre>-<es|en>.webp` (el almacén de capturas).
 */
export const RECIBO_VIAJE_PUBLICADA = true;

export const CAPTURAS_RECIBO_VIAJE = {
  pasajero: ['pregunta', 'acciones', 'pagina'],
  conductor: ['qr'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-recibo-viaje-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIAS_RECIBO_VIAJE: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: {
    pasajero: {
      id: 'ride-receipt',
      titulo: 'Tu recibo de viaje',
      resumen:
        'Al terminar cada viaje puedes tener tu recibo por correo, descargarlo en PDF, compartirlo o imprimirlo. Tú decides si lo quieres, y siempre queda guardado en «Mis viajes».',
      explicacion: [
        'Cuando termina tu viaje, la app te pregunta «¿Quieres tu recibo?». Toca «Por correo» y te llega al correo de tu cuenta. Si no lo quieres, toca «No, gracias». Donde el recibo es obligatorio después de cada viaje, te lo enviamos por correo automáticamente.',
        'Si marcas «Recordar mi elección», no te volvemos a preguntar: te lo enviamos siempre, o nunca, según lo que elegiste. Puedes cambiarlo cuando quieras en «Cuenta», en «Recibo de viaje».',
        'Tu recibo queda guardado en «Mis viajes» aunque hayas dicho que no. Abre el viaje y toca «Descargar PDF» para guardarlo o imprimirlo, «Compartir» para mandar el enlace por la app que prefieras, o «Enviar a mi correo».',
        'El recibo dice la fecha, la recogida y el destino, la distancia y el tiempo, el desglose del precio, lo que cubrió un regalo o tu saldo, lo que pagaste y cómo lo pagaste, y el nombre y el vehículo de tu conductor.',
        'También puedes pedírselo a tu conductor al bajarte: te muestra un código QR, lo escaneas con la cámara de tu celular y ves tu recibo al momento.',
        'El recibo de viaje es un comprobante de tu pago. No es una factura fiscal.',
      ],
      capturas: [
        foto(
          'pregunta',
          'es',
          'La pregunta ¿Quieres tu recibo? al terminar el viaje, con los botones Por correo y No, gracias y la casilla Recordar mi elección.',
          'Al terminar, elige si quieres tu recibo por correo.',
        ),
        foto(
          'acciones',
          'es',
          'El recibo de un viaje en Mis viajes, con los botones Descargar PDF, Compartir y Enviar a mi correo.',
          'En «Mis viajes», abre el viaje para descargar o compartir tu recibo.',
        ),
        foto(
          'pagina',
          'es',
          'La página del recibo de viaje con el logo de Divoox, la recogida, el destino, el desglose del precio, lo pagado y los botones Descargar PDF e Imprimir.',
          'Así se ve tu recibo: listo para guardar o imprimir.',
        ),
      ],
      preguntas: [
        '¿Cómo recibo el recibo de mi viaje?',
        '¿Dónde está el recibo de mi viaje?',
        '¿Por qué no me llega el recibo de mi viaje al correo?',
        '¿Puedo descargar el recibo de un viaje en PDF?',
        '¿Cómo hago para que no me lleguen recibos por correo?',
        '¿Puedo imprimir el recibo de mi viaje?',
        '¿El recibo de viaje es una factura?',
      ],
      pasos: [
        'Al terminar tu viaje, toca «Por correo» en «¿Quieres tu recibo?».',
        'Para verlo después, entra a «Mis viajes» y abre el viaje.',
        'Toca «Descargar PDF», «Compartir» o «Enviar a mi correo».',
        'Para cambiar tu elección, entra a «Cuenta» y busca «Recibo de viaje».',
      ],
      nota: 'El enlace de un recibo se puede abrir durante noventa días. Después, tu recibo sigue en «Mis viajes».',
    },
    conductor: {
      id: 'drive-give-receipt',
      titulo: 'Entrega el recibo a tu pasajero',
      resumen:
        'Si tu pasajero te pide un recibo, toca «Entregar recibo» y muéstrale el código QR. Lo escanea con su cámara y ve su recibo con el logo de Divoox, para guardarlo o imprimirlo.',
      explicacion: [
        'Al terminar un viaje, en la pantalla «Viaje terminado» aparece el botón «Entregar recibo». Tócalo y la app muestra un código QR.',
        'Tu pasajero lo escanea con la cámara de su celular y se abre su recibo de viaje: la recogida, el destino, el precio y lo que pagó. Desde ahí lo descarga en PDF o lo imprime.',
        'Si prefieres, toca «Compartir enlace» y mándalo por la app que uses con tu pasajero.',
        'También lo encuentras después: en «Cuenta», abre «Mis viajes», toca el viaje y luego «Entregar recibo».',
        'No necesitas el correo ni el celular de tu pasajero, y la app no te los muestra. El recibo no cambia lo que ganas ni tu saldo.',
      ],
      capturas: [
        foto(
          'qr',
          'es',
          'El código QR de Entregar recibo en Divoox Driver, con el texto El pasajero lo escanea con su cámara y los botones Compartir enlace y Ocultar.',
          'Muéstrale el código a tu pasajero para que lo escanee.',
        ),
      ],
      preguntas: [
        '¿Cómo le doy un recibo a mi pasajero?',
        '¿Qué hago si el pasajero me pide una factura o un recibo?',
        '¿Puedo entregar el recibo de un viaje que ya terminó?',
      ],
      pasos: [
        'En «Viaje terminado», toca «Entregar recibo».',
        'Muestra el código QR a tu pasajero para que lo escanee.',
        'O toca «Compartir enlace» para mandárselo.',
      ],
      nota: 'El recibo de viaje no es una factura fiscal.',
    },
  },
  en: {
    pasajero: {
      id: 'ride-receipt',
      titulo: 'Your ride receipt',
      resumen:
        'After every ride you can get your receipt by email, download it as a PDF, share it or print it. Your receipt is always saved in “My rides.”',
      explicacion: [
        'When your ride ends, the app asks “Want your receipt?” Tap “By email” and it goes to the email on your account. If you don’t want it, tap “No, thanks.” Where a receipt is required after every ride, we email it automatically.',
        'If you check “Remember my choice,” we won’t ask again: we send it every time, or never, depending on what you picked. You can change it anytime in “Account,” under “Ride receipt.”',
        'Your receipt stays in “My rides” even if you said no. Open the ride and tap “Download PDF” to save or print it, “Share” to send the link with the app you prefer, or “Send to my email.”',
        'The receipt shows the date, the pickup and drop-off, the distance and time, the price breakdown, what a gift or your balance covered, what you paid and how, and your driver’s name and vehicle.',
        'You can also ask your driver as you get out: they show you a QR code, you scan it with your phone’s camera, and you see your receipt right away.',
        'The ride receipt is proof of your payment. It is not a tax invoice.',
      ],
      capturas: [
        foto(
          'pregunta',
          'en',
          'The Want your receipt? question at the end of the ride, with the By email and No, thanks buttons and the Remember my choice checkbox.',
          'When the ride ends, choose whether you want your receipt by email.',
        ),
        foto(
          'acciones',
          'en',
          'A ride receipt in My rides, with the Download PDF, Share and Send to my email buttons.',
          'In “My rides,” open the ride to download or share your receipt.',
        ),
        foto(
          'pagina',
          'en',
          'The ride receipt page with the Divoox logo, the pickup, the drop-off, the price breakdown, the amount paid and the Download PDF and Print buttons.',
          'This is your receipt: ready to save or print.',
        ),
      ],
      preguntas: [
        'How do I get a receipt for my ride?',
        'Where is my ride receipt?',
        'Why didn’t I get my ride receipt by email?',
        'Can I download my ride receipt as a PDF?',
        'How do I stop getting receipts by email?',
        'Can I print my ride receipt?',
        'Is the ride receipt an invoice?',
      ],
      pasos: [
        'When your ride ends, tap “By email” under “Want your receipt?”',
        'To see it later, go to “My rides” and open the ride.',
        'Tap “Download PDF,” “Share” or “Send to my email.”',
        'To change your choice, go to “Account” and find “Ride receipt.”',
      ],
      nota: 'A receipt link can be opened for ninety days. After that, your receipt is still in “My rides.”',
    },
    conductor: {
      id: 'drive-give-receipt',
      titulo: 'Give your rider a receipt',
      resumen:
        'If your rider asks for a receipt, tap “Give receipt” and show them the QR code. They scan it with their camera and see their receipt with the Divoox logo, ready to save or print.',
      explicacion: [
        'When a ride ends, the “Ride completed” screen shows the “Give receipt” button. Tap it and the app shows a QR code.',
        'Your rider scans it with their phone’s camera and their ride receipt opens: the pickup, the drop-off, the price and what they paid. From there they can download it as a PDF or print it.',
        'If you prefer, tap “Share link” and send it with the app you use with your rider.',
        'You can also find it later: in “Account,” open “My rides,” tap the ride and then “Give receipt.”',
        'You don’t need your rider’s email or phone number, and the app doesn’t show them to you. The receipt doesn’t change your earnings or your balance.',
      ],
      capturas: [
        foto(
          'qr',
          'en',
          'The Give receipt QR code in Divoox Driver, with the text The rider scans it with their camera and the Share link and Hide buttons.',
          'Show the code to your rider so they can scan it.',
        ),
      ],
      preguntas: [
        'How do I give my rider a receipt?',
        'What do I do if a rider asks me for an invoice or a receipt?',
        'Can I give a receipt for a ride that already ended?',
      ],
      pasos: [
        'On “Ride completed,” tap “Give receipt.”',
        'Show the QR code to your rider so they can scan it.',
        'Or tap “Share link” to send it to them.',
      ],
      nota: 'The ride receipt is not a tax invoice.',
    },
  },
};
