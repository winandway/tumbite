import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leerImportacion } from '../panel/TabuladorGerente';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «el deber de ustedes es tomar esos precios y agregárselos al
 * sistema») — todos los países. La página de referencia ya no es un lugar donde se pierden precios:
 * «Guardar en Divoox» abre el tabulador del panel con sus precios en el enlace, y el panel los lee igual.
 */
const PAGINA = readFileSync(
  join(__dirname, '..', '..', '..', '..', 'progreso', 'tabulador-precios', 'index.html'),
  'utf8',
);

describe('C-TABULADOR-SERVIDOR · página de referencia', () => {
  it('tiene «Guardar en Divoox» y ya no dice que se guarda solo en el celular', () => {
    expect(PAGINA).toContain('id="guardarEnDivoox"');
    expect(PAGINA).not.toContain('se guarda solo en este celular</div>');
  });

  it('el enlace lleva los precios de la ciudad (sin ejemplos ni rechazados) y el panel los lee igual', () => {
    const codigo =
      /function filasParaDivoox[\s\S]*?\n {6}}\n {6}function enlaceDivoox[\s\S]*?\n {6}}\n/.exec(
        PAGINA,
      )?.[0];
    expect(codigo, 'no encontré las funciones del enlace en la página').toBeTruthy();
    const S = {
      filas: {
        guayana: [
          { lugar: 'Castillito', via: 'Zona 1', moto: 2, carro: 4, estado: 'propuesto' },
          { lugar: 'Unare', via: 'Zona 2', moto: 3, carro: null, estado: 'aprobado' },
          {
            lugar: 'Ejemplo',
            via: 'Zona 1',
            moto: 9,
            carro: 9,
            estado: 'propuesto',
            ejemplo: true,
          },
          { lugar: 'Viejo', via: 'Zona 1', moto: 1, carro: 1, estado: 'rechazado' },
          { lugar: 'Sin precio', via: 'Zona 3', moto: null, carro: null, estado: 'propuesto' },
        ],
      },
    };
    const enlace = new Function('S', `${codigo}\nreturn enlaceDivoox('guayana');`)(S) as string;
    expect(enlace.startsWith('https://divoox.com/es/panel/zone-prices#importar=')).toBe(true);
    expect(leerImportacion(new URL(enlace).hash)).toEqual([
      { lugar: 'Castillito', via: 'Zona 1', moto: 2, carro: 4 },
      { lugar: 'Unare', via: 'Zona 2', moto: 3, carro: null },
    ]);
  });
});
