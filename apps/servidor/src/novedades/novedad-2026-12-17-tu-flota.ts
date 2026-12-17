import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-tu-flota',
  desde: 'Tu flota y tu Fleet Partner en Cuenta (17 dic 2026)',
  tituloEs: 'Ahora ves a tu Fleet Partner en Cuenta',
  cuerpoEs:
    'Si trabajas con la flota de un Fleet Partner, en Cuenta, en «Tu zona y soporte», ya aparece «Tu flota» con su nombre. No tienes que hacer nada. Actualiza la app para verlo.',
  tituloEn: 'You now see your Fleet Partner in Account',
  cuerpoEn:
    'If you work with a Fleet Partner’s fleet, “Your fleet” now shows their name in Account, under “Your zone and support.” You don’t need to do anything. Update the app to see it.',
} satisfies NovedadConductores;
