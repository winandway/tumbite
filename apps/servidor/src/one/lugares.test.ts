import { expect, it } from 'vitest';
import { type Subpedido, resolverLugar } from './lugares';

// C-DIRECCION-LARGA: Divoox One cortaba el texto antes de la ruta, y el país del final se perdía.
it('una dirección larga dicha a Divoox One llega entera al buscador, con su país', async () => {
  const rutas: string[] = [];
  const sub: Subpedido = async (_metodo, ruta) => {
    rutas.push(ruta);
    return { estado: 200, datos: { sugerencias: [] } };
  };
  const larga = `Avenida Bolívar, ${'frente a la plaza, '.repeat(10)}Venezuela`;
  await resolverLugar(sub, [], larga, null, 'es');
  const q = new URLSearchParams(rutas[0]?.split('?')[1]).get('q') ?? '';
  expect(q.length).toBeGreaterThan(120);
  expect(q).toMatch(/Venezuela$/i);
});
