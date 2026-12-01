import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_PANEL } from './textos';

/**
 * C-MIS-COMERCIOS (1 dic 2026) — todos los países. El comercio que se registra en la web (divoox.com →
 * Panel) puede escribir el código del equipo de su Gerente de Zona y entra a «Mis comercios» al
 * instante. La empresa de logística no lo lleva.
 */
describe('C-MIS-COMERCIOS · el código del Gerente en el registro web del comercio', () => {
  it('la casilla existe en los dos idiomas, se manda como «invitacion» y no en empresas', () => {
    expect(TEXTOS_PANEL.es.codigoGerente).toBe('Código de tu Gerente de Zona (opcional)');
    expect(TEXTOS_PANEL.en.codigoGerente).toBe('Your Zone Manager’s code (optional)');
    const s = readFileSync(join(import.meta.dirname, 'Acceso.tsx'), 'utf8');
    expect(s).toContain("modo === 'registro' && !empresa && (");
    expect(s).toContain(
      '...(!empresa && v.invitacion.trim() ? { invitacion: v.invitacion.trim() } : {})',
    );
    expect(s).toContain("x.campo === 'invitacion'");
  });
});
