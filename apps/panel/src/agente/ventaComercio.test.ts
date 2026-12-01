import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_AGENTE } from './textos';

/**
 * C-VENTA-COMERCIO (1 dic 2026) — todos los países con prepago. En «Vender saldo» del panel del Gerente
 * de Zona, debajo de buscar al conductor, salen sus comercios; al tocar uno se vende igual (monto,
 * medio y PIN) a `/datos/agent/business-sales`.
 */
describe('C-VENTA-COMERCIO en el panel del Gerente', () => {
  it('la lista de comercios y la venta a comercio, en los dos idiomas', () => {
    expect(TEXTOS_AGENTE.es.misComercios).toBe('O véndele a uno de tus comercios');
    expect(TEXTOS_AGENTE.en.misComercios).toBe('Or sell to one of your businesses');
    const s = readFileSync(join(import.meta.dirname, 'Agente.tsx'), 'utf8');
    expect(s).toContain("pedir<{ comercios: ComercioVenta[] }>('GET', '/datos/agent/businesses')");
    expect(s).toContain("comercio ? '/datos/agent/business-sales' : '/datos/agent/sales'");
    expect(s).toContain('data-testid="agente-comercios"');
  });
});
