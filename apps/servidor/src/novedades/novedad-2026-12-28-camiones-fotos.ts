import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-CAMIONES-ASISTENTE: borrador para Venezuela; Gerencia lo manda, nunca sale solo.
export default {
  clave: 'novedad-2026-12-28-camiones-fotos',
  desde: 'Camiones: fotos de la carga, ayudantes y ascensor (28 dic 2026)',
  tituloEs: 'En Camiones ves fotos de la carga',
  cuerpoEs:
    'Antes de dar tu precio puedes ver las fotos que sube el cliente, cuántos ayudantes pide, en qué piso es y si hay ascensor. Si pide un tipo de camión, el aviso solo les llega a los que tienen ese camión.',
  tituloEn: 'In Trucks you see photos of the load',
  cuerpoEn:
    'Before you give your price you can see the photos the customer uploads, how many helpers they need, what floor it is on and whether there is an elevator. If they ask for a type of truck, only drivers with that truck are notified.',
  pais: 'VE',
} satisfies NovedadConductores;
