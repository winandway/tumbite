import { describe, expect, it } from 'vitest';
import { aguaDelPais, paradasRecarga } from './agua';

/**
 * C-AGUA-RECARGA (9 dic 2026) — cada país con su agua. Estados Unidos solo vende el botellón lleno,
 * en galones y con el pasillo en inglés (C-CAPTURAS-POR-IDIOMA: la tienda de allá no dice «Agua en
 * botellón»). Latinoamérica recarga, en litros y con el pasillo en español.
 */
describe('C-AGUA-RECARGA: el agua de cada país', () => {
  it('Estados Unidos: venta, galones y pasillo en inglés', () => {
    const us = aguaDelPais('US');
    expect(us.modos).toEqual(['venta']);
    expect(us.pasillo).toBe('Bottled water');
    expect(us.tamanos.every((t) => t.galones && t.galones > 0)).toBe(true);
  });

  it('Venezuela: recarga y venta, litros y pasillo en español', () => {
    const ve = aguaDelPais('VE');
    expect(ve.modos).toEqual(['recarga', 'venta']);
    expect(ve.pasillo).toBe('Agua en botellón');
    expect(ve.tamanos.some((t) => t.galones)).toBe(false);
  });

  it('con los llenos, el cliente ve la parada dos hecha', () => {
    expect(
      paradasRecarga('llenos', 'listo', 'en', { comercio: 'X', botellones: 1 }).map(
        (p) => p.estado,
      ),
    ).toEqual(['hecha', 'hecha', 'ahora']);
  });
});
