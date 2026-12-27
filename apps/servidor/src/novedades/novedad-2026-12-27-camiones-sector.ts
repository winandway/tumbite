import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-CAMIONES-SOLO-SECTOR: borrador para Venezuela; se manda después del aviso de Camiones, nunca sale solo.
export default {
  clave: 'novedad-2026-12-27-camiones-sector',
  desde: 'Camiones: el sector antes del acuerdo, la dirección al aceptar (27 dic 2026)',
  tituloEs: 'En Camiones ves el sector y la distancia',
  cuerpoEs:
    'Cuando te llega una carga ves de qué sector a qué sector va y cuántos kilómetros hay en línea recta, para que pongas tu precio. La dirección exacta te sale cuando el cliente acepta tu acuerdo. Si necesitas saber algo más del lugar, pregúntaselo por el chat.',
  tituloEn: 'In Trucks you see the area and the distance',
  cuerpoEn:
    'When you get a load, you see which area it goes from and to, and how many kilometers there are in a straight line, so you can set your price. You get the exact address when the customer accepts your deal. If you need to know more about the place, ask in the chat.',
  pais: 'VE',
} satisfies NovedadConductores;
