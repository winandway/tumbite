import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-driver-mapa-y-pocos-megas',
  desde: 'Mapa al abrir, ruta al pasajero y menos megas en Driver (17 dic 2026)',
  tituloEs: 'Driver abre con el mapa y gasta menos megas',
  cuerpoEs:
    'Al abrir Driver, el mapa aparece enseguida en la zona donde estabas, sin esperar a que el teléfono te encuentre. Al aceptar un viaje, la ruta hasta el pasajero se ve marcada por las calles, de una vez. Además, la app ahora gasta bastantes menos megas mientras estás conectado: tus ofertas siguen llegando igual de rápido. Actualiza Driver desde la tienda para tenerlo.',
  tituloEn: 'Driver opens on the map and uses less data',
  cuerpoEn:
    'When you open Driver, the map shows up right away on the area where you were, without waiting for the phone to find you. When you accept a ride, the route to the passenger is drawn along the streets right away. The app also uses a lot less data while you are online, and your offers still arrive just as fast. Update Driver from the store to get it.',
} satisfies NovedadConductores;
