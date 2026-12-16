import type { BotonAvisoGeneral } from '@tumbite/compartido';

/**
 * C-AVISOS-GENERALES · Novedades automáticas (13 dic 2026, Richard por Gerencia) — todos los países.
 *
 * Toda rama que cambie algo que el conductor ve o hace agrega aquí su novedad, en palabras del
 * conductor, en español y en inglés. Cuando el tren llega a producción, el reloj la deja como
 * BORRADOR en «Avisos a conductores» del panel (una sola vez por clave, aunque el reloj corra cada
 * minuto). Nunca sale sola: Gerencia la revisa, la ajusta si quiere y la manda o la programa. Si
 * Gerencia la descarta, no vuelve a aparecer.
 *
 * Reglas del texto (las revisa la prueba `avisosGenerales.test.ts` con la misma revisión del panel):
 * - Sin emojis, sin mayúsculas sostenidas, sin palabras técnicas y sin nombres de proveedores.
 * - Dice qué cambió y qué tiene que hacer el conductor, con los nombres de los botones tal como salen.
 * - La clave no cambia nunca (es lo que evita el borrador repetido).
 */
export type NovedadConductores = {
  clave: string;
  /** Qué publicación la trajo, para que Gerencia sepa de dónde salió. */
  desde: string;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
  boton?: BotonAvisoGeneral;
  /** Solo un país (VE, US, PE…); sin él, todos. */
  pais?: string;
};

export const NOVEDADES_CONDUCTORES: readonly NovedadConductores[] = [
  {
    clave: 'novedad-2026-12-16-un-solo-telefono',
    desde: 'Aviso al quedar fuera por entrar en otro teléfono (16 dic 2026)',
    tituloEs: 'Tu cuenta funciona en un solo teléfono',
    cuerpoEs:
      'Si entras con tu cuenta en otro teléfono, en el anterior se cierra la sesión y deja de recibir viajes. Ahora ese teléfono te dice por qué, para que sepas dónde sigues conectado. Usa un solo teléfono para trabajar y mantén Divoox Driver actualizado.',
    tituloEn: 'Your account works on one phone',
    cuerpoEn:
      'If you sign in on another phone, you’re signed out on the old one and it stops getting trips. Now that phone tells you why, so you know where you’re still online. Use one phone to drive and keep Divoox Driver up to date.',
    boton: 'actualizar',
  },
  {
    clave: 'novedad-2026-12-15-atras-no-rechaza',
    desde: 'El botón atrás ya no rechaza (15 dic 2026)',
    tituloEs: 'El botón «atrás» ya no rechaza tus ofertas',
    cuerpoEs:
      'Cuando te llega un viaje, el botón «atrás» del teléfono ya no lo rechaza. La oferta se queda en pantalla hasta que toques «Aceptar» o «Rechazar», o hasta que se acabe el tiempo. Actualiza Divoox Driver para tenerlo.',
    tituloEn: 'The “back” button no longer declines your offers',
    cuerpoEn:
      'When a trip comes in, your phone’s “back” button no longer declines it. The offer stays on screen until you tap “Accept” or “Decline,” or until time runs out. Update Divoox Driver to get it.',
    boton: 'actualizar',
  },
  {
    clave: 'novedad-2026-12-15-ubicacion-todo-el-tiempo',
    desde: 'Driver ya no se desconecta solo (15 dic 2026)',
    tituloEs: 'Actualiza Divoox Driver y elige «Permitir todo el tiempo»',
    cuerpoEs:
      'Con la versión nueva, Divoox Driver sigue enviando tu ubicación aunque cierres la app o apagues la pantalla, y vuelve sola si tu teléfono la cierra. Actualiza Divoox Driver, toca «Conectarme» y, cuando te lo pida, elige «Permitir todo el tiempo». Después sigue los pasos de batería de tu teléfono que te muestra la app.',
    tituloEn: 'Update Divoox Driver and choose “Allow all the time”',
    cuerpoEn:
      'With the new version, Divoox Driver keeps sending your location even if you close the app or turn off the screen, and comes back on its own if your phone closes it. Update Divoox Driver, tap “Go online,” and when asked, choose “Allow all the time.” Then follow the battery steps for your phone that the app shows you.',
    boton: 'actualizar',
  },
  {
    clave: 'novedad-2026-12-15-sin-foto-al-conectar',
    desde: 'Sin foto al conectarse (15 dic 2026)',
    tituloEs: 'Ya no te pedimos foto para conectarte',
    cuerpoEs:
      'Te conectas y aceptas tus carreras sin que la app te pida una foto de tu cara. Solo la pedimos si el equipo de Divoox descubre algo raro. Si estabas esperando para conectarte, toca «Conectarme» otra vez.',
    tituloEn: 'No more photo to go online',
    cuerpoEn:
      'You go online and accept your trips without the app asking for a photo of your face. We only ask for one if the Divoox team finds something unusual. If you were waiting to go online, tap “Go online” again.',
  },
  {
    clave: 'novedad-2026-12-15-contacto-atencion',
    desde: 'Contacto de atención de la zona (15 dic 2026)',
    tituloEs: 'Quién te atiende en tu zona',
    cuerpoEs:
      'En «Mi equipo» ahora ves a la persona que te atiende en tu zona, con su cargo y su WhatsApp. Puede ser tu Gerente de Zona o un Gerente de operaciones de tu equipo. Si necesitas ayuda, escríbele desde ahí.',
    tituloEn: 'Who helps you in your zone',
    cuerpoEn:
      'In “My team” you now see the person who helps you in your zone, with their role and WhatsApp. It can be your Zone Manager or an Operations Manager on your team. If you need help, message them from there.',
  },
  {
    clave: 'novedad-2026-12-14-licencia-reverso',
    desde: 'Arreglo del paso «Tu licencia, por el reverso» (14 dic 2026)',
    tituloEs: 'Ya puedes seguir con tus papeles',
    cuerpoEs:
      'Si la app se quedó en «Tu licencia, por el reverso» y solo te dejaba tocar «Reintentar», ya está arreglado. Toca «Reintentar» otra vez: tu foto se guarda y sigues con el paso que sigue. Tu licencia ya aprobada no cambia.',
    tituloEn: 'You can keep going with your documents',
    cuerpoEn:
      'If the app got stuck on “Your license, back” and only let you tap “Try again,” it is fixed. Tap “Try again” once more: your photo is saved and you move on to the next step. Your already approved license does not change.',
    pais: 'VE',
  },
  {
    clave: 'novedad-2026-12-13-desconexion',
    desde: 'Arreglo de la desconexión (13 dic 2026)',
    tituloEs: 'Si estás conectado y no te entran viajes',
    cuerpoEs:
      'Si la app dice que estás conectado pero no te entran viajes, o te pide abrir Divoox Driver, toca «Desconectarme» y después «Conectarme». Así la app vuelve a mandar tu ubicación y te llegan las ofertas. Actualiza Divoox Driver a la última versión para que no te vuelva a pasar.',
    tituloEn: 'Online but not getting rides?',
    cuerpoEn:
      'If the app says you are online but no rides come in, or it asks you to open Divoox Driver, tap “Go offline” and then “Go online.” The app sends your location again and offers start coming in. Update Divoox Driver to the latest version so it does not happen again.',
    boton: 'actualizar',
  },
  {
    clave: 'novedad-2026-12-10-foto-perfil',
    desde: 'Cambiar la foto de perfil (10 dic 2026)',
    tituloEs: 'Ya puedes cambiar tu foto de perfil',
    cuerpoEs:
      'Si tu foto no se ve bien, entra a «Cuenta», luego a «Mis datos y vehículo», y toca «Tomar una foto nueva»: de frente, con buena luz, con camisa, sin gorra ni lentes oscuros. El equipo de Divoox la revisa y, mientras tanto, sigues trabajando con la de siempre.',
    tituloEn: 'You can now change your profile photo',
    cuerpoEn:
      'If your photo does not look right, go to “Account,” then “My details and vehicle,” and tap “Take a new photo”: facing forward, in good light, wearing a shirt, with no cap or sunglasses. The Divoox team reviews it and you keep working with your current photo in the meantime.',
    boton: 'foto',
  },
  {
    clave: 'novedad-2026-12-13-recarga-pago-movil',
    desde: 'Recarga de saldo por pago móvil (13 dic 2026)',
    tituloEs: 'Recarga tu saldo con pago móvil',
    cuerpoEs:
      'Ahora puedes recargar tu saldo con pago móvil. Entra a «Mi equipo»: debajo del pago móvil de tu Gerente, paga, toca «Ya pagué», escribe el monto y la referencia, agrega la captura del pago y toca «Enviar a mi Gerente». Tu Gerente lo confirma y el saldo entra a tu cuenta. Actualiza Divoox Driver para verlo; también puedes hacerlo en divoox.com/panel/top-up.',
    tituloEn: 'Add balance with mobile payment',
    cuerpoEn:
      'You can now add balance with mobile payment. Go to “My team”: below your Manager’s mobile payment details, pay, tap “I paid,” enter the amount and the reference, attach the payment screenshot and tap “Send to my Manager.” Your Manager confirms it and the balance is added to your account. Update Divoox Driver to see it; you can also do it at divoox.com/panel/top-up.',
    boton: 'equipo',
    pais: 'VE',
  },
];
