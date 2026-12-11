import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { FLEX_COPIA_DE_DOCS, FLEX_EN_DOCS, Flex, imgFlex } from './Flex';

/**
 * C-PAQUETE-DIETA (7 dic 2026) — todos los países. La página pública de Divoox Flex lee de public/docs
 * las capturas que comparte con las guías (ya no van copiadas en public/flex): toda imagen que muestra,
 * en los dos idiomas, existe de verdad, y ninguna copia vuelve a public/flex.
 */
const PUBLICO = join(process.cwd(), 'apps', 'panel', 'public');

afterEach(cleanup);

describe('C-PAQUETE-DIETA · las capturas de la página de Flex', () => {
  for (const idioma of ['es', 'en'] as const)
    it(`toda imagen de la página en ${idioma} existe en la carpeta pública`, () => {
      const { container } = render(<Flex idioma={idioma} />);
      const fuentes = [...container.querySelectorAll('img')].map(
        (i) => i.getAttribute('src') ?? '',
      );
      expect(fuentes.length).toBeGreaterThan(3);
      const faltan = fuentes.filter((s) => s.startsWith('/') && !existsSync(join(PUBLICO, s)));
      expect(faltan).toEqual([]);
    });

  it('las copias exactas de una captura de Docs con otro nombre tampoco vuelven a public/flex', () => {
    for (const [clave, docs] of Object.entries(FLEX_COPIA_DE_DOCS)) {
      const i = clave.endsWith('-en') ? 'en' : 'es';
      expect(imgFlex(clave.slice(0, -3), i)).toBe(docs);
      expect(existsSync(join(PUBLICO, docs)), docs).toBe(true);
      expect(existsSync(join(PUBLICO, 'flex', `${clave}.webp`)), clave).toBe(false);
    }
  });

  it('las que comparte con Docs no se copian otra vez en public/flex', () => {
    for (const n of FLEX_EN_DOCS)
      for (const i of ['es', 'en'] as const) {
        expect(imgFlex(n, i)).toBe(`/docs/flex-${n}-${i}.webp`);
        expect(existsSync(join(PUBLICO, 'flex', `${n}-${i}.webp`)), `${n}-${i}`).toBe(false);
      }
  });
});
