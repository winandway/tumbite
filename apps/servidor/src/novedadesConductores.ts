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
    clave: 'novedad-2026-12-14-racha-divoox',
    desde: 'Racha Divoox y premios de rango (14 dic 2026)',
    tituloEs: 'Nueva Racha Divoox: conéctate y paga menos comisión',
    cuerpoEs:
      'Cada hora conectado en tu ciudad te da centavos de descuento en la comisión de Divoox de tus próximos viajes. Con 4 horas el día cuenta para tu racha, y los días seguidos suben tu multiplicador hasta el doble. Si te desconectas tú, vuelve antes de 25 minutos o pierdes lo de ese día; si se cae la señal, no pierdes nada. Mírala en el inicio. En «Cuenta», «Premios de rango» te dice cuántos puntos te faltan para tu próximo premio. Actualiza la app.',
    tituloEn: 'New Divoox Streak: stay online, pay a lower fee',
    cuerpoEn:
      'Every hour online in your city gives you cents off the Divoox fee on your next rides. With 4 hours, the day counts for your streak, and days in a row raise your multiplier up to double. If you go offline yourself, come back within 25 minutes or you lose that day’s discount; if your signal drops, you lose nothing. See it on the home screen. In “Account,” “Rank rewards” shows how many points you need for your next reward. Update the app.',
    boton: 'actualizar',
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
