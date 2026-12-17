import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { accionDeMotivo } from './papeles/logica';
import { textosUbicacionPrecisa } from './textosUbicacionPrecisa';

/** C-UBICACION-PRECISA (17 dic 2026, Gerencia): Driver no deja conectarse con la ubicación aproximada. */
const inicio = readFileSync(new URL('./Inicio.tsx', import.meta.url), 'utf8');

describe('C-UBICACION-PRECISA · Driver', () => {
  it('el motivo «ubicacion_precisa» ofrece abrir los ajustes', () => {
    expect(accionDeMotivo('ubicacion_precisa')).toBe('ajustes');
  });
  it('el aviso existe en español y en inglés, con su botón', () => {
    for (const i of ['es', 'en'] as const) {
      const t = textosUbicacionPrecisa(i);
      expect(t.titulo.length).toBeGreaterThan(5);
      expect(t.boton.length).toBeGreaterThan(3);
      expect(t.texto).not.toMatch(/virtual|bot\b/i);
    }
  });
  it('conectarse (general y por servicio) revisa la ubicación aproximada antes de pedir nada', () => {
    expect(inicio.match(/await ubicacionAproximada\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(inicio).toContain("'ubicacion_precisa'");
    expect(inicio).toContain('Linking.openSettings()');
  });
});
