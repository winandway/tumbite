import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { claveOfertaComida, ofertaComidaParaMostrar } from './ofertaTiempo';

/**
 * C-OFERTA-VENCIDA-SE-CIERRA en comida (16 dic 2026, todos los países): el teléfono guardaba como
 * vencido el PEDIDO entero. Si el conductor dejaba pasar la oferta, el servidor se la volvía a
 * ofrecer (otra hora de oferta) y la app nunca la mostraba: «Waiting for orders» con una oferta
 * viva en el servidor. La clave es pedido + hora de la oferta, como en los viajes.
 */
describe('la reoferta del mismo pedido de comida se muestra', () => {
  const primera = { id: 'p1', ofertaEn: '2026-12-16 05:30:52' };
  const reoferta = { id: 'p1', ofertaEn: '2026-12-16 05:32:43' };
  it('la primera vencida aquí no tapa la reoferta del mismo pedido', () => {
    const vencidas = new Set([claveOfertaComida(primera)]);
    expect(ofertaComidaParaMostrar([reoferta], vencidas)).toBe(reoferta);
  });
  it('la misma oferta vencida aquí no vuelve a salir', () => {
    const vencidas = new Set([claveOfertaComida(primera)]);
    expect(ofertaComidaParaMostrar([primera], vencidas)).toBeNull();
  });
  it('el inicio usa la clave con la hora de la oferta (tarjeta, vencimiento y alarma)', () => {
    const f = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(f).toMatch(/comidaALaVista\(\s*aceptando,\s*ofertas,\s*vencidasAqui,/);
    expect(f).toContain('key={claveOfertaComida(ofertaComida)}');
    expect(f).toContain('vencerHoja(claveOfertaComida(ofertaComida))');
    expect(f).not.toMatch(/comida@\$\{o(fertaComida)?\.id\}`/);
  });
});
