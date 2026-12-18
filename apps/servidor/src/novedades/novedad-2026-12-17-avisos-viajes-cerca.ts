import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-avisos-viajes-cerca',
  desde: 'Aviso a conductores desconectados cuando hay viajes esperando (17 dic 2026)',
  pais: 'VE',
  tituloEs: 'Te avisamos cuando hay viajes esperando',
  cuerpoEs:
    'Cuando hay varios clientes esperando un conductor en tu ciudad y no alcanzan los conductores conectados, te mandamos un aviso con el número real de viajes que esperan, para que abras Divoox Driver y te conectes. Solo te llega si puedes tomar ese viaje, como mucho tres veces al día y nunca de madrugada, salvo que trabajes a esa hora. Para no recibirlos, apaga «Avisos de mucha demanda» en tu perfil.',
  tituloEn: 'We let you know when rides are waiting',
  cuerpoEn:
    'When several riders are waiting for a driver in your city and there aren’t enough drivers online, we send you an alert with the real number of rides waiting, so you can open Divoox Driver and go online. It only reaches you if you can take that ride, at most three times a day and never at night, unless you work at that hour. To stop them, turn off “High-demand alerts” in your profile.',
} satisfies NovedadConductores;
