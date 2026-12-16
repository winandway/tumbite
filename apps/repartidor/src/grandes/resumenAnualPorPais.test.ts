import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosResumenAnual } from './resumenAnualTextos';

describe('C-RESUMEN-ANUAL-POR-PAIS: «Tu año» con la unidad y el consejo del país', () => {
  it('fuera de EE. UU.: kilómetros y sin el registro de millas', () => {
    for (const idioma of ['es', 'en'] as const) {
      const t = textosResumenAnual(idioma, false);
      expect(t.unidad).toBe('km');
      expect(t.ayuda).not.toMatch(/millas|mileage/i);
    }
  });
  it('en EE. UU.: millas y el consejo para los impuestos', () => {
    expect(textosResumenAnual('es', true).ayuda).toContain('registro de millas');
    expect(textosResumenAnual('en', true).unidad).toBe('miles');
  });
  it('Inicio le pasa el país del conductor y lo ganado va en verde', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toMatch(/<ResumenAnual[\s\S]{0,120}millas=\{usaMillas\(paisDelCodigoZona/);
    const r = readFileSync(join(import.meta.dirname, 'ResumenAnual.tsx'), 'utf8');
    expect(r).toContain('color: C.exito }}');
  });
});
