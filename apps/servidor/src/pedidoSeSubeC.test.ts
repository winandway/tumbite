import { describe } from 'vitest';
import { matriz } from './pruebas/pedidoSeSube';

/** C-PEDIDO-SE-SUBE: cada pieza pedida llega a su botón con la app ya instalada (partida para que corra a la vez). */
describe('C-PEDIDO-SE-SUBE: cada pieza, motocarro y motocarga', () => {
  matriz('motocarro');
  matriz('motocarga');
});
