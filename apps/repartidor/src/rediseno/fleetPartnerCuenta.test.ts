import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flotaDelConductor } from './piezasZonaYSoporte';

/**
 * C-FLEET-PARTNER-VISIBLE (17 dic 2026, Richard por Gerencia) — todos los países · Driver. Los
 * conductores de la flota de Luis Villamizar decían «aparece el gerente y el subgerente, pero tú no».
 * En Cuenta, en «Tu zona y soporte», cada conductor de una flota ve «Tu flota: <nombre> · Fleet Partner».
 * Las pantallas de React Native no se dibujan aquí: se comprueba la regla y el código.
 */
const bloque = readFileSync(join(import.meta.dirname, 'ZonaYSoporte.tsx'), 'utf8');

describe('C-FLEET-PARTNER-VISIBLE: Driver, Cuenta › Tu zona y soporte', () => {
  it('con flota, devuelve su nombre; sin flota (o con un servidor viejo), nada', () => {
    expect(flotaDelConductor({ flota: { nombre: 'Luis Villamizar' } })).toBe('Luis Villamizar');
    expect(flotaDelConductor({ flota: { nombre: '  Luis Villamizar ' } })).toBe('Luis Villamizar');
    expect(flotaDelConductor({ flota: null })).toBeNull();
    expect(flotaDelConductor({})).toBeNull();
    expect(flotaDelConductor(null)).toBeNull();
    expect(flotaDelConductor({ flota: { nombre: '   ' } })).toBeNull();
  });

  it('la fila dice «Tu flota: … · Fleet Partner» en español y «Your fleet: … · Fleet Partner» en inglés', () => {
    expect(bloque).toContain('`Tu flota: ${n} · Fleet Partner`');
    expect(bloque).toContain('`Your fleet: ${n} · Fleet Partner`');
    expect(bloque).toContain('testID="cuenta-tu-flota"');
  });

  it('va antes del grupo de WhatsApp, y el bloque se ve aunque la flota sea lo único que hay', () => {
    expect(bloque.indexOf('cuenta-lista-flota')).toBeGreaterThan(0);
    expect(bloque.indexOf('cuenta-lista-flota')).toBeLessThan(
      bloque.indexOf('cuenta-lista-grupo-zona'),
    );
    expect(bloque).toMatch(/if \(!p\.visible && !flota\) return null;/);
  });

  it('la flota llega de /repartidor/mi-gerente y la fila no se toca (nada que abrir ni cambiar)', () => {
    const tu = readFileSync(join(import.meta.dirname, '..', 'grandes', 'TuGerente.tsx'), 'utf8');
    expect(tu).toMatch(/flota\?: \{ nombre: string \} \| null;/);
    const fila = bloque.slice(
      bloque.indexOf('cuenta-lista-flota'),
      bloque.indexOf('cuenta-tu-flota'),
    );
    expect(fila).not.toContain('alTocar');
  });
});
