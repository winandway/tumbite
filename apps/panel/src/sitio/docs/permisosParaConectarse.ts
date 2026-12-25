import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CONEXION-CON-PERMISOS (25 dic 2026) — todos los países · Driver Android. Guía pública para el
 * conductor (sección «Conductores»), en español e inglés: los dos permisos que Divoox Driver pide para
 * conectarse y por qué.
 *
 * Las capturas son REALES de Divoox Driver en Android contra el sitio de pruebas (español en El Vigía,
 * inglés en Detroit, Michigan), con cuentas de prueba y datos neutros. Viven en el almacén
 * (`docs/capturas-almacen/recorrido-permisos-conectarse-<nombre>-<es|en>.webp`, C-CAPTURAS-ALMACEN).
 */
export const PERMISOS_PARA_CONECTARSE_PUBLICADA = true;

type Nombre = 'motivo' | 'divulgacion' | 'bateria';
const foto = (nombre: Nombre, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-permisos-conectarse-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_PERMISOS_PARA_CONECTARSE: Record<Idioma, Guia> = {
  es: {
    id: 'permissions-to-go-online',
    titulo: 'Los dos permisos que necesitas para conectarte (Android)',
    resumen:
      'Para que no dejes de recibir viajes con la pantalla apagada, Divoox Driver en Android te pide dos cosas antes de conectarte: la ubicación en «Permitir todo el tiempo» y quitarle el ahorro de batería a la app. Se hace una sola vez.',
    explicacion: [
      'Muchos teléfonos cierran las apps cuando apagas la pantalla, para ahorrar batería. Si cierran Divoox Driver, deja de enviar tu ubicación, sigues viéndote conectado y no te llega ningún viaje. Con estos dos permisos, tu teléfono deja trabajar a la app.',
      'Primero, la ubicación. Al deslizar para conectarte, la app te explica para qué usa tu ubicación y cuándo: solo mientras estás conectado o con un viaje en curso. Toca «Continuar» y, en la pantalla de tu teléfono, elige «Permitir todo el tiempo» (en algunos teléfonos dice «Permitir siempre»).',
      'Segundo, la batería. La app te muestra los pasos de tu marca de teléfono. Toca «Batería de Driver» y elige «Sin restricciones» o «No optimizar». Si tu teléfono tiene «Inicio automático», actívalo para Divoox Driver. Vuelve a la app y toca «Ya lo hice».',
      'Si dices «Ahora no» o «Después», la app no te conecta y te deja el motivo a la vista, con un botón para hacerlo cuando quieras. Cuando termines, verás «Listo. Ahora desliza para conectarte».',
      'Si ya estabas conectado y aparece el aviso «Tu ubicación no se está actualizando», toca su botón: la app revisa estos dos permisos y tu GPS, y te dice cuál falta.',
      'En iPhone no hace falta nada de esto.',
    ],
    capturas: [
      foto(
        'motivo',
        'es',
        'El inicio de Divoox Driver, desconectado, con el aviso Para conectarte, la ubicación tiene que estar en Permitir todo el tiempo y el botón rojo Dar el permiso, encima de la barra verde Desliza para conectarte.',
        'Si falta un permiso, la app te lo dice y te da el botón para resolverlo.',
      ),
      foto(
        'divulgacion',
        'es',
        'La pantalla Divoox Driver usa tu ubicación con la app cerrada, con los recuadros Qué, Cuándo y Para qué, el botón rojo Continuar y el enlace Ahora no.',
        'Antes de pedir el permiso, la app te explica para qué usa tu ubicación.',
      ),
      foto(
        'bateria',
        'es',
        'La hoja Que tu teléfono no apague Divoox Driver, con los pasos numerados, el botón rojo Batería de Driver y los botones Ya lo hice y Después.',
        'Quita el ahorro de batería con los pasos de tu teléfono y toca «Ya lo hice».',
      ),
    ],
    preguntas: [
      '¿Por qué no me deja conectarme?',
      '¿Por qué dejan de llegarme viajes con la pantalla apagada?',
      '¿Qué es «Permitir todo el tiempo»?',
      '¿Cómo le quito el ahorro de batería a Divoox Driver?',
      '¿Divoox ve mi ubicación cuando estoy desconectado?',
    ],
    pasos: [
      'Abre Divoox Driver y desliza para conectarte.',
      'Lee la explicación de la ubicación y toca «Continuar».',
      'En la pantalla de tu teléfono, elige «Permitir todo el tiempo» y vuelve a la app.',
      'En la hoja de batería, toca «Batería de Driver» y elige «Sin restricciones».',
      'Vuelve a la app, toca «Ya lo hice» y desliza para conectarte.',
    ],
    nota: 'Tu ubicación solo se usa mientras estás conectado o tienes un viaje, pedido o ruta en curso. Al desconectarte, deja de recogerse.',
  },
  en: {
    id: 'permissions-to-go-online',
    titulo: 'The two permissions you need to go online (Android)',
    resumen:
      'So you keep getting requests with the screen off, Divoox Driver on Android asks for two things before you go online: location set to “Allow all the time” and battery saving turned off for the app. You do it once.',
    explicacion: [
      'Many phones close apps when you turn the screen off, to save battery. If they close Divoox Driver, it stops sending your location, you still look online, and no request reaches you. With these two permissions, your phone lets the app work.',
      'First, location. When you slide to go online, the app explains what it uses your location for and when: only while you are online or on a trip. Tap “Continue” and, on your phone’s screen, choose “Allow all the time.”',
      'Second, battery. The app shows the steps for your phone brand. Tap “Driver battery” and choose “Unrestricted” or “Don’t optimize.” If your phone has “Autostart,” turn it on for Divoox Driver. Go back to the app and tap “I did it.”',
      'If you tap “Not now” or “Later,” the app does not put you online and keeps the reason in view, with a button to do it whenever you want. When you finish, you will see “Done. Now slide to go online.”',
      'If you were already online and the notice “Your location isn’t updating” shows up, tap its button: the app checks these two permissions and your GPS, and tells you which one is missing.',
      'On iPhone none of this is needed.',
    ],
    capturas: [
      foto(
        'motivo',
        'en',
        'The Divoox Driver home screen, offline, with the notice To go online, location has to be set to Allow all the time and the red Give permission button, above the green Slide to go online bar.',
        'If a permission is missing, the app tells you and gives you the button to fix it.',
      ),
      foto(
        'divulgacion',
        'en',
        'The screen Divoox Driver uses your location when the app is closed, with the What, When and What for boxes, the red Continue button and the Not now link.',
        'Before asking for the permission, the app explains what it uses your location for.',
      ),
      foto(
        'bateria',
        'en',
        'The sheet Keep your phone from closing Divoox Driver, with the numbered steps, the red Driver battery button and the I did it and Later buttons.',
        'Turn off battery saving with the steps for your phone and tap “I did it.”',
      ),
    ],
    preguntas: [
      'Why can’t I go online?',
      'Why do requests stop arriving when my screen is off?',
      'What is “Allow all the time”?',
      'How do I turn off battery saving for Divoox Driver?',
      'Does Divoox see my location when I am offline?',
    ],
    pasos: [
      'Open Divoox Driver and slide to go online.',
      'Read the location explanation and tap “Continue.”',
      'On your phone’s screen, choose “Allow all the time” and go back to the app.',
      'On the battery sheet, tap “Driver battery” and choose “Unrestricted.”',
      'Go back to the app, tap “I did it,” and slide to go online.',
    ],
    nota: 'Your location is only used while you are online or have a trip, order, or route in progress. When you go offline, it stops being collected.',
  },
};
