import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026) — todos los países, Divoox Driver. La guía «Actualiza Divoox Driver sin
 * gastar tus datos», en español e inglés. Sin ciudades ni datos reales.
 *
 * La tarjeta y la ventana solo existen en el teléfono (en la web no se actualiza nada): sus capturas se
 * toman con la versión nueva instalada desde Google Play y se guardan como
 * `apps/panel/public/docs/driver-actualizar-<nombre>-<es|en>.webp`. Hasta entonces la guía no se publica
 * (ninguna guía sin capturas); al tenerlas, se enciende aquí.
 */
export const ACTUALIZAR_DRIVER_PUBLICADA = false;

export const CAPTURAS_ACTUALIZAR_DRIVER = ['tarjeta', 'lo-nuevo'] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/driver-actualizar-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_ACTUALIZAR_DRIVER: Record<Idioma, Guia> = {
  es: {
    id: 'drive-update-app',
    titulo: 'Actualiza Divoox Driver sin gastar tus datos',
    resumen:
      'Cuando hay una versión nueva, la app te dice qué mejora y tú eliges: actualizar ahora o esperar al wifi. Después te cuenta qué cambió y dónde está.',
    explicacion: [
      'En el Inicio sale una tarjeta con la versión nueva y una línea con lo que mejora. No sale durante un viaje, un pedido, una ruta ni una oferta.',
      '«Actualizar ahora» la descarga mientras sigues trabajando. La app se reinicia para instalarla solo cuando no llevas nada.',
      '«Esperar al wifi» no gasta tus datos: la app la descarga cuando tu teléfono tenga wifi, la tengas abierta y no estés conectado. Google Play te pide confirmarla. Si usas el wifi que comparte otro celular, se gastan los datos de ese celular.',
      'A veces la versión nueva se vuelve necesaria para conectarte. Empieza de madrugada, entre las 3 y las 5 a. m. de tu ciudad, y la tarjeta te dice qué día. Si ya estás conectado, sigues recibiendo. Solo una corrección urgente se pide al momento.',
      'Al abrir la app ya actualizada sale una sola vez «Lo nuevo en tu app», con tres mejoras como mucho y dónde está cada una. También queda en «Avisos». En iPhone la actualización se hace desde la App Store.',
      '«Contar cómo me va» abre el chat de soporte. Con tu mensaje van la versión de la app y el modelo de tu teléfono, para que el equipo te ayude más rápido.',
    ],
    capturas: [
      foto(
        'tarjeta',
        'es',
        'La tarjeta de versión nueva en el Inicio de Divoox Driver, con la línea Lo que mejora y los botones Actualizar ahora y Esperar al wifi.',
        'Lo que mejora y tus dos opciones.',
      ),
      foto(
        'lo-nuevo',
        'es',
        'La ventana Lo nuevo en tu app, con las mejoras, dónde está cada una y los botones Entendido y Contar cómo me va.',
        'Qué cambió y dónde está, una sola vez.',
      ),
    ],
    preguntas: [
      '¿Cómo actualizo Divoox Driver sin gastar mis datos?',
      '¿Qué trae la versión nueva de Divoox Driver?',
      '¿Desde cuándo tengo que actualizar para conectarme?',
    ],
    pasos: [
      'En el Inicio, lee en la tarjeta qué mejora la versión nueva.',
      'Toca «Actualizar ahora» o «Esperar al wifi».',
      'Confirma en Google Play cuando te lo pida.',
      'Al abrir la app actualizada, lee «Lo nuevo en tu app» y toca «Entendido».',
    ],
  },
  en: {
    id: 'drive-update-app',
    titulo: 'Update Divoox Driver without using your data',
    resumen:
      'When there’s a new version, the app tells you what gets better and you choose: update now or wait for Wi-Fi. Then it shows you what changed and where to find it.',
    explicacion: [
      'On Home you see a card with the new version and one line about what gets better. It doesn’t show during a trip, an order, a route or an offer.',
      '“Update now” downloads it while you keep working. The app restarts to install it only when you have nothing in progress.',
      '“Wait for Wi-Fi” saves your data: the app downloads it when your phone has Wi-Fi, the app is open and you’re offline in Driver. Google Play asks you to confirm. If you use another phone’s hotspot, it uses that phone’s data.',
      'Sometimes the new version becomes required to go online. That starts early in the morning, between 3 and 5 a.m. in your city, and the card tells you which day. If you’re already online, you keep getting offers. Only an urgent fix is required right away.',
      'When you open the updated app, “What’s new in your app” shows once, with three improvements at most and where to find each one. It also stays in “Alerts.” On iPhone you update from the App Store.',
      '“Tell us how it’s going” opens the support chat. Your message includes the app version and your phone model, so the team can help you faster.',
    ],
    capturas: [
      foto(
        'tarjeta',
        'en',
        'The new version card on the Divoox Driver Home, with the What gets better line and the Update now and Wait for Wi-Fi buttons.',
        'What gets better and your two options.',
      ),
      foto(
        'lo-nuevo',
        'en',
        'The What’s new in your app window, with the improvements, where to find each one and the Got it and Tell us how it’s going buttons.',
        'What changed and where to find it, just once.',
      ),
    ],
    preguntas: [
      'How do I update Divoox Driver without using my data?',
      'What’s in the new version of Divoox Driver?',
      'When do I have to update to go online?',
    ],
    pasos: [
      'On Home, read on the card what the new version makes better.',
      'Tap “Update now” or “Wait for Wi-Fi.”',
      'Confirm in Google Play when it asks you.',
      'When you open the updated app, read “What’s new in your app” and tap “Got it.”',
    ],
  },
};
