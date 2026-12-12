import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sinIdentificadores } from './sinIdentificadores';

describe('C-PRUEBAS-SIN-AZAR: buscar un dato reservado no tropieza con un identificador al azar', () => {
  // El caso real del 12 dic: el PIN era 8642 y el identificador del pasajero terminó en esas cifras.
  const ficha = {
    pasajero: { id: '9b7f3c03-6e0a-4140-9e0f-07f8bc018642', nombre: 'Lucía Pasajera' },
    pin: { requerido: true, usado: true },
  };

  it('el identificador al azar no cuenta como el dato', () => {
    expect(JSON.stringify(ficha)).toContain('8642');
    expect(sinIdentificadores(ficha)).not.toContain('8642');
    expect(sinIdentificadores(ficha)).toContain('Lucía Pasajera');
  });

  it('el dato de verdad se sigue viendo, también pegado a un identificador', () => {
    expect(sinIdentificadores({ ...ficha, pin: { numero: '8642' } })).toContain('8642');
    expect(sinIdentificadores({ nota: 'PIN 8642 de 9B7F3C03-6E0A-4140-9E0F-07F8BC018642' })).toBe(
      '{"nota":"PIN 8642 de id"}',
    );
  });

  // De tres a seis cifras (un PIN, un código, un trozo de teléfono): ahí el azar sí acierta. Un teléfono
  // entero de diez cifras o más no cabe por casualidad en un identificador.
  it('ninguna prueba del servidor busca cifras reservadas en el texto con identificadores al azar', () => {
    const raiz = join(__dirname, '..');
    const frágil = /JSON\.stringify\([^)]*\)\)\.not\.toContain\('\d{3,6}'\)/;
    const malas = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((a) => /\.test\.tsx?$/.test(a) && !a.endsWith('sinIdentificadores.test.ts'))
      .filter((a) => frágil.test(readFileSync(join(raiz, a), 'utf8')));
    expect(malas).toEqual([]);
  });
});
