import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leerEnvioAutomatico, leerImportacion } from '../panel/TabuladorGerente';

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

  it('C-TABULADOR-ENVIO-SOLO: el enlace lleva SOLO lo que cambió el equipo, y va a mandarse solo', () => {
    const codigo =
      /function filasParaDivoox[\s\S]*?\n {6}}\n {6}function firmaDe[\s\S]*?\n {6}}\n {6}function enlaceDivoox[\s\S]*?\n {6}}\n/.exec(
        PAGINA,
      )?.[0];
    expect(codigo, 'no encontré las funciones del enlace en la página').toBeTruthy();
    const original = {
      filas: {
        guayana: [
          { id: 1, lugar: 'Castillito', via: 'Zona 1', moto: 2, carro: 4, estado: 'propuesto' },
          { id: 2, lugar: 'Unare', via: 'Zona 2', moto: 3, carro: 5, estado: 'propuesto' },
        ],
      },
    };
    const S = {
      filas: {
        guayana: [
          // El equipo cambió Castillito; Unare quedó igual (no se manda: volvería a subir el viejo).
          { id: 1, lugar: 'Castillito', via: 'Zona 1', moto: 1.3, carro: 2.5, estado: 'propuesto' },
          { id: 2, lugar: 'Unare', via: 'Zona 2', moto: 3, carro: 5, estado: 'propuesto' },
          {
            id: 9,
            lugar: 'Sector nuevo',
            via: 'Zona 1',
            moto: 1.3,
            carro: null,
            estado: 'propuesto',
          },
          {
            id: 7,
            lugar: 'Ejemplo',
            via: 'Zona 1',
            moto: 9,
            carro: 9,
            estado: 'propuesto',
            ejemplo: true,
          },
          { id: 8, lugar: 'Viejo', via: 'Zona 1', moto: 1, carro: 1, estado: 'rechazado' },
        ],
      },
    };
    const location = { href: 'https://divoox-progreso.sitios.dev/tabulador-precios/#puerto-ordaz' };
    const enlace = new Function(
      'S',
      'original',
      'location',
      `${codigo}\nreturn enlaceDivoox('guayana', filasParaDivoox('guayana', original));`,
    )(S, original, location) as string;
    expect(enlace.startsWith('https://divoox.com/es/panel/zone-prices#importar=')).toBe(true);
    const hash = new URL(enlace).hash;
    expect(leerImportacion(hash)).toEqual([
      { lugar: 'Castillito', via: 'Zona 1', moto: 1.3, carro: 2.5 },
      { lugar: 'Sector nuevo', via: 'Zona 1', moto: 1.3, carro: null },
    ]);
    // El panel lo manda solo y vuelve SOLO a la página de Divoox.
    expect(leerEnvioAutomatico(hash)).toMatchObject({
      auto: true,
      volver: 'https://divoox-progreso.sitios.dev/tabulador-precios/',
    });
    expect(leerEnvioAutomatico('#auto=1&volver=https%3A%2F%2Fotro.sitio%2F').volver).toBeNull();
  });

  it('nunca dice que algo quedó guardado o esperando sin mandarlo, y al abrir manda lo pendiente', () => {
    expect(PAGINA).not.toMatch(/esperando a Gerencia|queda en este celular hasta/);
    expect(PAGINA).toContain('function mandarPendientes()');
    expect(PAGINA).toContain('Tus precios se enviaron a Divoox ✅');
  });
});
