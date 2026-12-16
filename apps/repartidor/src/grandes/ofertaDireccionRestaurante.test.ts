import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('C-OFERTA-COMIDA-DIRECCION-EN-SU-LUGAR', () => {
  it('la dirección del restaurante va bajo «Recoger en», no suelta después de la ruta', () => {
    const s = readFileSync(join(import.meta.dirname, 'Oferta.tsx'), 'utf8');
    expect(s).toContain('detalle: oferta.restaurante.direccion');
    const ruta = s.indexOf('<RutaDriver');
    expect(s.indexOf('{oferta.restaurante.direccion}', ruta)).toBe(-1);
  });
});
