import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { vendeSaldoEn } from './gerenteSaldo';

/**
 * C-GERENTE-SIN-SALDO-EN-EEUU (16 dic 2026): a un conductor de Estados Unidos la tarjeta de su Gerente
 * le decía «sells you balance», y allá no hay saldo prepago (Stripe Connect). El auditor de tiendas lo
 * marcó NO APTO en las capturas de Novi. En los demás países el Gerente sí vende saldo.
 */
describe('la tarjeta del Gerente no promete saldo donde no lo hay', () => {
  it('en Estados Unidos no vende saldo; en Venezuela y Colombia sí', () => {
    expect(vendeSaldoEn('US')).toBe(false);
    expect(vendeSaldoEn('us')).toBe(false);
    expect(vendeSaldoEn('VE')).toBe(true);
    expect(vendeSaldoEn('CO')).toBe(true);
  });
  it('la tarjeta del inicio elige su texto por el país del Gerente', () => {
    const f = readFileSync(join(import.meta.dirname, 'TuGerente.tsx'), 'utf8');
    expect(f).toContain('subtitulo={vendeSaldoEn(g.pais) ? t.teAyuda : t.teAyudaSinSaldo}');
    expect(f).not.toContain('subtitulo={t.teAyuda}');
  });
});
