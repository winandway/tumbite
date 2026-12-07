import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PLANTILLA-NOMBRE-CABE (6 dic 2026): en Configuración, a 375 px, el nombre de una plantilla de
 * WhatsApp largo (divoox_driver_carrera_ya_no_es_tuya) se partía en dos renglones y el recorrido del
 * panel en celular (e2e/recorrido/panelCelular.spec.ts) dejó main en rojo. El nombre va en un solo
 * renglón, recortado con «…», y entero en el globo.
 */
const css = readFileSync(join(__dirname, 'rezagados.css'), 'utf8');
const regla = css.match(/\.wa-plantillas code \{([^}]*)\}/)?.[1] ?? '';

describe('C-PLANTILLA-NOMBRE-CABE · el nombre de la plantilla no se parte a 375 px', () => {
  it('un solo renglón, recortado con «…» (nunca partido letra a letra)', () => {
    expect(regla).toMatch(/white-space:\s*nowrap/);
    expect(regla).toMatch(/text-overflow:\s*ellipsis/);
    expect(regla).toMatch(/overflow:\s*hidden/);
    expect(regla).not.toMatch(/word-break:\s*break-all|overflow-wrap:\s*anywhere/);
  });

  it('el nombre entero queda en el globo', () => {
    const pieza = readFileSync(join(__dirname, 'WhatsappAvisos.tsx'), 'utf8');
    expect(pieza).toContain('<code title={nombre}>{nombre}</code>');
  });
});
