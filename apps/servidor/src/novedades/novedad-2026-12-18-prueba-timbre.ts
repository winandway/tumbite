import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-18-prueba-timbre',
  desde: 'Prueba de timbre al aprobar la cuenta (18 dic 2026, app Driver nueva)',
  tituloEs: 'Prueba que te lleguen los viajes',
  cuerpoEs:
    'Ahora puedes comprobar tú mismo que las ofertas te llegan. Conéctate, toca Hacer la prueba y en 20 segundos te mandamos una oferta de prueba: deja la app abierta y el volumen alto. No cobras ni pagas nada. Si no te llega, la app te dice qué revisar. Puedes repetirla cuando quieras desde Cuenta, en Probar el timbre.',
  tituloEn: 'Test that trips reach you',
  cuerpoEn:
    'You can now check for yourself that offers reach you. Go online, tap Do the test and in 20 seconds we send you a test offer: keep the app open and the volume up. You are not paid or charged anything. If it does not reach you, the app tells you what to check. You can repeat it any time from Account, in Test the ring.',
  boton: 'inicio',
} satisfies NovedadConductores;
