import type { NovedadConductores } from './tipo';

export default {
  clave: 'novedad-2026-12-13-desconexion',
  desde: 'Arreglo de la desconexión (13 dic 2026)',
  tituloEs: 'Si estás conectado y no te entran viajes',
  cuerpoEs:
    'Si la app dice que estás conectado pero no te entran viajes, o te pide abrir Divoox Driver, toca «Desconectarme» y después «Conectarme». Así la app vuelve a mandar tu ubicación y te llegan las ofertas. Actualiza Divoox Driver a la última versión para que no te vuelva a pasar.',
  tituloEn: 'Online but not getting rides?',
  cuerpoEn:
    'If the app says you are online but no rides come in, or it asks you to open Divoox Driver, tap “Go offline” and then “Go online.” The app sends your location again and offers start coming in. Update Divoox Driver to the latest version so it does not happen again.',
  boton: 'actualizar',
} satisfies NovedadConductores;
