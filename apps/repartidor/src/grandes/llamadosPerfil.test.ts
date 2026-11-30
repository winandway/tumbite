import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 0.5b-2 (30 nov 2026): el conductor apaga o enciende en su perfil los avisos de «hay mucha demanda
 * en tu zona» (el WhatsApp lo promete: «puedes dejar de recibir estos avisos desde tu perfil»).
 */
describe('0.5b-2 · avisos de mucha demanda en el perfil de Driver', () => {
  const s = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('lee y guarda la preferencia en el servidor, en español e inglés', () => {
    expect(s).toMatch(/'GET', '\/datos\/repartidor\/llamados'/);
    expect(s).toMatch(/'PUT', '\/datos\/repartidor\/llamados', \{ recibir: nuevo \}/);
    expect(s).toContain("'Avisos de mucha demanda'");
    expect(s).toContain("'High-demand alerts'");
  });
});
