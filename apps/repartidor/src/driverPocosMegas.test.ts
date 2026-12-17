import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-DRIVER-POCOS-MEGAS (17 dic 2026) — todos los países · Driver.
 * Conductores de El Vigía: «consume demasiado mega». Aunque el servidor tenga apagada la «pregunta corta»,
 * el inicio ya no baja TODO cada 5 s: lo que cambia rápido (ofertas, viaje) va cada vuelta y lo demás
 * (billetera, panel de servicios, rutas de Flex) una vez por minuto.
 */
const inicio = readFileSync(join(import.meta.dirname, 'Inicio.tsx'), 'utf8');

describe('C-DRIVER-POCOS-MEGAS · el inicio de Driver', () => {
  it('pide a la pregunta corta que, en la vuelta de siempre, baje "todo" solo una vez por minuto', () => {
    expect(inicio).toMatch(/comoAntesTodoCadaMs:\s*60_000/);
  });
  it('sigue sondeando cada 5 s (el timbre y las ofertas no se tocan)', () => {
    expect(inicio).toContain('useSondeo(preguntaCorta.vuelta, 5000, true, true');
  });
});
