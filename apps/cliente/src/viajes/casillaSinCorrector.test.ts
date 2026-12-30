import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-DESTINO-SIN-CORRECTOR (30 dic 2026) — todos los países, app cliente. Con el teclado en inglés, el
 * corrector del iPhone cambiaba «Sambil Valencia» por «Symbol Valencia» mientras la persona escribía a
 * dónde va: la app contestaba que no encontraba el lugar, o proponía lugares de España.
 */
describe('C-DESTINO-SIN-CORRECTOR', () => {
  it('la casilla del destino y de la recogida no deja que el teléfono cambie lo escrito', () => {
    const f = readFileSync(join(__dirname, 'BuscarDestino.tsx'), 'utf8');
    const casillas = f.match(/<TextInput\s[\s\S]*?\/>/g) ?? [];
    expect(casillas).toHaveLength(1);
    expect(casillas[0]).toContain('autoCorrect={false}');
    expect(casillas[0]).toContain('spellCheck={false}');
  });
});
