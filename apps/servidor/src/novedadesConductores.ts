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
    clave: 'novedad-2026-12-14-codigo-para-iniciar',
    desde: 'Viaje que no se empezó en la app (14 dic 2026)',
    tituloEs: 'Mete el código para que tu viaje cuente',
    cuerpoEs:
      'Cuando te encuentres con tu pasajero, escribe su código de 4 números y desliza «Desliza para iniciar el viaje». Si no lo haces, el viaje y tu pago no quedan registrados. A los 5 minutos de tocar «Llegué» te recordamos. Antes de empezar ya ves escrito a dónde llevas al pasajero. Actualiza Divoox Driver a la última versión.',
    tituloEn: 'Enter the code so your trip counts',
    cuerpoEn:
      'When you meet your rider, enter their 4-digit code and use “Slide to start the ride.” If you don’t, the trip and your payment aren’t recorded. We remind you 5 minutes after you tap “I’ve arrived.” Before starting, you can already see where you’re taking the rider. Update Divoox Driver to the latest version.',
    boton: 'actualizar',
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
