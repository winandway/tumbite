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
    clave: 'novedad-2026-12-14-llamado-automatico',
    desde: 'Llamado automático de conductores (14 dic 2026)',
    tituloEs: 'Te avisamos cuando te necesitan cerca',
    cuerpoEs:
      'Cuando en tu ciudad hay clientes pidiendo y faltan conductores conectados, Divoox te manda un aviso con lo que pasa de verdad, por ejemplo: «Hay 3 clientes pidiendo carro cerca de ti». Al tocarlo, Divoox Driver se abre listo para que deslices y te conectes. Te llega como mucho una vez cada 2 horas y 3 veces al día, nunca de madrugada. Si no quieres recibirlo, apágalo en tu perfil, en «Avisos de mucha demanda».',
    tituloEn: 'We let you know when you’re needed nearby',
    cuerpoEn:
      'When customers in your city are requesting and there aren’t enough drivers online, Divoox sends you an alert with what is really happening, for example: “3 customers are requesting a car near you.” Tap it and Divoox Driver opens ready for you to slide and go online. You get it at most once every 2 hours and 3 times a day, never overnight. If you don’t want it, turn it off in your profile, under “High-demand alerts.”',
  },
  {
    clave: 'novedad-2026-12-14-viaje-esperando',
    desde: 'Viajes que esperan conductor (14 dic 2026)',
    tituloEs: 'Un viaje que rechazaste puede volver a ti',
    cuerpoEs:
      'Si rechazas un viaje y a los pocos minutos sigues siendo el único conductor libre cerca, ese viaje te vuelve a llegar para que lo pienses de nuevo. Y si estás desconectado y un pasajero espera cerca de ti, te llega el aviso «Hay un viaje esperándote cerca», como mucho una vez cada 15 minutos. Conéctate en Divoox Driver para recibirlo.',
    tituloEn: 'A ride you declined may come back to you',
    cuerpoEn:
      'If you decline a ride and a few minutes later you are still the only free driver nearby, that ride comes back to you so you can reconsider. And if you are offline and a rider is waiting near you, you get the alert “A ride is waiting for you nearby,” at most once every 15 minutes. Go online in Divoox Driver to receive it.',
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
