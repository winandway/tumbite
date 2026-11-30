import { describe, expect, it } from 'vitest';
import { esPanelGerente, redireccionPanelGerente, rutaPanelGerente } from './panelGerente';

/** C-UN-SOLO-NOMBRE: el panel del Gerente de Zona en su idioma; lo viejo redirige con 301. */
describe('C-UN-SOLO-NOMBRE · la dirección del panel del Gerente de Zona', () => {
  it('en español /es/gerente y en inglés /manager', () => {
    expect(rutaPanelGerente('es')).toBe('/es/gerente');
    expect(rutaPanelGerente('en')).toBe('/manager');
    expect(rutaPanelGerente('es', true)).toBe('/es/gerente/password');
  });
  it('/agent y /es/agent (y su /password) llevan a la nueva; nada más se toca', () => {
    expect(redireccionPanelGerente('/agent')).toBe('/manager');
    expect(redireccionPanelGerente('/es/agent')).toBe('/es/gerente');
    expect(redireccionPanelGerente('/agent/password')).toBe('/manager/password');
    expect(redireccionPanelGerente('/es/agent/password')).toBe('/es/gerente/password');
    expect(redireccionPanelGerente('/agentes')).toBeNull();
    expect(redireccionPanelGerente('/agent/manifest.json')).toBeNull();
    expect(redireccionPanelGerente('/zone-managers')).toBeNull();
  });
  it('el panel responde en las dos direcciones nuevas', () => {
    expect(esPanelGerente('/manager')).toBe(true);
    expect(esPanelGerente('/gerente')).toBe(true);
    expect(esPanelGerente('/gerente/password')).toBe(true);
    expect(esPanelGerente('/agent')).toBe(false);
  });
});
