import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-CAMIONES-HORA y C-CAMIONES-ENCARGADO: borrador para Venezuela; Gerencia lo manda, nunca sale solo.
export default {
  clave: 'novedad-2026-12-28-camiones-hora',
  desde: 'Camiones: la hora de recogida y a quién buscar (28 dic 2026)',
  tituloEs: 'En Camiones ves la hora y a quién buscar',
  cuerpoEs:
    'Cuando el cliente pone la hora de recogida, la ves junto al día antes de dar tu precio. Y si puso quién te espera en la recogida o en la entrega, su nombre y su teléfono te salen en «Mis fletes» apenas acepta tu acuerdo.',
  tituloEn: 'In Trucks you see the time and who to look for',
  cuerpoEn:
    'When the customer sets a pickup time, you see it next to the day before you give your price. And if they added who will meet you at pickup or delivery, their name and phone number show up in “My hauls” as soon as they accept your deal.',
  pais: 'VE',
} satisfies NovedadConductores;
