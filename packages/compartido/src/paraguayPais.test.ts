import { describe, expect, it } from 'vitest';
import { datosPais, paisDePrefijo } from './pais/paises';
import { formatearMonto } from './dinero';

/**
 * C-PAIS-PARAGUAY (4 dic 2026, Richard: «vamos a abrir Paraguay en Ciudad del Este y lanzar en PY»).
 * El guaraní no lleva decimales, el prefijo es 595 y la hora es la de Asunción.
 */
describe('C-PAIS-PARAGUAY: Paraguay como país del sistema', () => {
  it('moneda, prefijo, hora y dirección', () => {
    const py = datosPais('PY');
    expect(py?.moneda).toBe('PYG');
    expect(py?.monedaCobro).toBe('PYG');
    expect(py?.prefijo).toBe('595');
    expect(py?.zonaHoraria).toBe('America/Asuncion');
    expect(py?.idioma).toBe('es');
    expect(py?.direccion).toContain('ciudad');
  });

  it('el 595 lleva a Paraguay y no choca con otro país', () => {
    expect(paisDePrefijo('595')).toBe('PY');
    expect(paisDePrefijo('59')).toBeNull();
  });

  it('el guaraní se muestra sin decimales', () => {
    expect(formatearMonto(150000, 'PYG', 'es')).toMatch(/150[.\s]?000/);
    expect(formatearMonto(150000, 'PYG', 'es')).not.toMatch(/[.,]00\b/);
  });
});
