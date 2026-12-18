import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia) — todos los países. Guía pública para el
 * conductor (sección «Conductores»), en español e inglés: la prueba de timbre al quedar aprobado.
 *
 * Las capturas son REALES de Divoox Driver (web) contra el servidor local, tomadas con
 * `scripts/recorrido/capturas-driver-timbre-bienvenida.mjs` (español en El Vigía, inglés en Novi, Michigan)
 * y guardadas en `apps/panel/public/docs/recorrido-timbre-bienvenida-<nombre>-<es|en>.webp`.
 * Datos neutros; nada del panel del equipo.
 */
export const TIMBRE_BIENVENIDA_PUBLICADA = true;

type Nombre = 'tarjeta' | 'cuenta' | 'oferta' | 'ok' | 'fallo';
const foto = (nombre: Nombre, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-timbre-bienvenida-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_TIMBRE_BIENVENIDA: Record<Idioma, Guia> = {
  es: {
    id: 'test-your-ring',
    titulo: 'La prueba de timbre: comprueba que te llegan los viajes',
    resumen:
      'Cuando tu cuenta queda aprobada, Divoox Driver te deja hacer una prueba: te mandamos una oferta de mentira, con su aviso y su sonido, para que sepas que los viajes te van a llegar. No cobras ni pagas nada.',
    explicacion: [
      'Cuando aprobamos tu cuenta te avisamos: «Tu cuenta está lista». Abre Divoox Driver y conéctate. Arriba del inicio aparece la tarjeta «Vamos a probar que te lleguen los viajes». La prueba solo se hace cuando estás conectado: si no, no podemos saber si te suena.',
      'Toca «Hacer la prueba». La app dice: «Te mandamos una oferta de prueba en 20 segundos. Deja la app abierta y el volumen alto». Toca «Empezar la cuenta» y verás una cuenta regresiva grande, 3, 2, 1. Cuando llega a cero te mandamos la oferta.',
      'La oferta de prueba llega igual que una real: con su aviso, su sonido y su pantalla de oferta, que dice «PRUEBA DE TIMBRE». Toca «Aceptar viaje» para confirmar que te llegó. No es un viaje real: no se crea ningún cobro, comisión ni bono, y no cuenta en tu contra si la ignoras.',
      'Si todo salió bien, la app dice «¡Te llegó!» y en cuántos segundos respondiste. Tu cuenta queda marcada como probada.',
      'Si algo falló, la app te dice qué pasó y qué revisar: activar las notificaciones de Divoox Driver, subir el volumen y quitar el modo silencio o «No molestar», dejar la app «sin restricciones» en la batería, o comprobar que tienes internet. Cuando lo arregles, toca «Probar otra vez».',
      'Si ahora no puedes, toca «Ahora no»: la tarjeta vuelve unas horas después. Puedes repetir la prueba cuando quieras desde Cuenta, en «Probar el timbre». Hasta 8 veces al día, con 20 segundos de espera entre una y otra.',
      'Si te aprobamos cuando estabas desconectado, no pasa nada: el aviso te dice «Abre Divoox Driver, conéctate y haz la prueba de timbre». Necesitas la versión más reciente de Divoox Driver; si no la tienes, actualízala desde la tienda.',
    ],
    capturas: [
      foto(
        'tarjeta',
        'es',
        'El inicio de Divoox Driver, conectado, con la tarjeta Vamos a probar que te lleguen los viajes arriba, el botón rojo Hacer la prueba y el enlace Ahora no.',
        'Conectado, arriba del inicio ves la tarjeta de la prueba.',
      ),
      foto(
        'cuenta',
        'es',
        'La hoja de la prueba con la cuenta regresiva grande en rojo, el número 3, y el texto Te mandamos una oferta de prueba en 3 segundos. Deja la app abierta y el volumen alto.',
        'Una cuenta regresiva, 3, 2, 1: deja la app abierta y el volumen alto.',
      ),
      foto(
        'oferta',
        'es',
        'La pantalla de oferta de Divoox Driver con el texto PRUEBA DE TIMBRE: toca Aceptar para confirmar que te llegó, el aviso No es un viaje real: no cobras ni pagas nada y los botones Aceptar viaje y Rechazar.',
        'La oferta de prueba suena como una real. Toca «Aceptar viaje».',
      ),
      foto(
        'ok',
        'es',
        'La hoja de resultado con el título verde ¡Te llegó!, los segundos que tardaste en responder y el botón Listo.',
        'Si llegó bien, la app te lo dice y en cuántos segundos.',
      ),
      foto(
        'fallo',
        'es',
        'La hoja de resultado con el título rojo No te llegó bien, el motivo, qué revisar y los botones Probar otra vez y Cerrar.',
        'Si falló, te dice qué revisar y puedes probar otra vez.',
      ),
    ],
    preguntas: [
      '¿Cómo sé si me van a llegar los viajes?',
      '¿Qué es la prueba de timbre?',
      '¿Me cobran o me pagan por la prueba?',
      '¿Qué hago si la prueba no me llegó?',
      '¿Puedo repetir la prueba?',
    ],
    pasos: [
      'Abre Divoox Driver y conéctate.',
      'En la tarjeta «Vamos a probar que te lleguen los viajes», toca «Hacer la prueba».',
      'Toca «Empezar la cuenta», deja la app abierta y el volumen alto.',
      'Cuando llegue la oferta de prueba, toca «Aceptar viaje».',
      'Si falló, sigue lo que dice la app y toca «Probar otra vez».',
    ],
    nota: 'La prueba no es un viaje: no cobra, no paga, no suma comisión ni bono, y no cambia tu calificación ni tu tasa de aceptación.',
  },
  en: {
    id: 'test-your-ring',
    titulo: 'The ring test: check that trips reach you',
    resumen:
      'Once your account is approved, Divoox Driver lets you run a test: we send you a practice offer, with its alert and its sound, so you know trips will reach you. You are not paid or charged anything.',
    explicacion: [
      'When we approve your account we let you know: “Your account is ready.” Open Divoox Driver and go online. At the top of the home screen you see the card “Let’s test that trips reach you.” The test only runs while you are online: otherwise we cannot know whether your phone rings.',
      'Tap “Do the test.” The app says: “We send you a test offer in 20 seconds. Keep the app open and the volume up.” Tap “Start the countdown” and you see a big countdown, 3, 2, 1. When it reaches zero we send you the offer.',
      'The test offer arrives just like a real one: with its alert, its sound and its offer screen, which says “RING TEST.” Tap “Accept ride” to confirm it reached you. It is not a real trip: no charge, commission or bonus is created, and it does not count against you if you ignore it.',
      'If everything went well, the app says “It reached you!” and how many seconds you took to answer. Your account is marked as tested.',
      'If something failed, the app tells you what happened and what to check: turn on Divoox Driver notifications, turn the volume up and turn off silent mode or “Do not disturb,” set the app to “Unrestricted” in your battery settings, or check that you have internet. When you have fixed it, tap “Try again.”',
      'If you cannot do it right now, tap “Not now”: the card comes back a few hours later. You can repeat the test any time from Account, in “Test the ring.” Up to 8 times a day, with 20 seconds between tries.',
      'If we approved you while you were offline, no problem: the notification says “Open Divoox Driver, go online and do the ring test.” You need the latest version of Divoox Driver; if you do not have it, update it from the store.',
    ],
    capturas: [
      foto(
        'tarjeta',
        'en',
        'The Divoox Driver home screen, online, with the card Let’s test that trips reach you at the top, the red Do the test button and the Not now link.',
        'Online, you see the test card at the top of the home screen.',
      ),
      foto(
        'cuenta',
        'en',
        'The test sheet with the big red countdown, the number 3, and the text We send you a test offer in 3 seconds. Keep the app open and the volume up.',
        'A countdown, 3, 2, 1: keep the app open and the volume up.',
      ),
      foto(
        'oferta',
        'en',
        'The Divoox Driver offer screen with the text RING TEST: tap Accept to confirm it reached you, the notice This is not a real ride: you are not paid or charged and the Accept ride and Decline buttons.',
        'The test offer rings like a real one. Tap “Accept ride.”',
      ),
      foto(
        'ok',
        'en',
        'The result sheet with the green title It reached you!, how many seconds you took to answer and the Done button.',
        'If it arrived well, the app tells you and how many seconds you took.',
      ),
      foto(
        'fallo',
        'en',
        'The result sheet with the red title It did not reach you well, the reason, what to check and the Try again and Close buttons.',
        'If it failed, it tells you what to check and you can try again.',
      ),
    ],
    preguntas: [
      'How do I know trips will reach me?',
      'What is the ring test?',
      'Am I charged or paid for the test?',
      'What do I do if the test did not reach me?',
      'Can I repeat the test?',
    ],
    pasos: [
      'Open Divoox Driver and go online.',
      'On the “Let’s test that trips reach you” card, tap “Do the test.”',
      'Tap “Start the countdown,” keep the app open and the volume up.',
      'When the test offer arrives, tap “Accept ride.”',
      'If it failed, follow what the app says and tap “Try again.”',
    ],
    nota: 'The test is not a trip: it does not charge, pay, add commission or a bonus, and it does not change your rating or your acceptance rate.',
  },
};
