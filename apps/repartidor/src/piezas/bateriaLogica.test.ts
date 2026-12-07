import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { debePedirBateria } from './bateriaLogica';

/**
 * C-BATERIA-AL-CONECTAR (6 dic 2026, Gerencia; Guayana): con el ahorro de batería encendido,
 * Android corta la ubicación de Driver con la pantalla apagada y el conductor queda «conectado
 * fantasma». Al conectarse (no en el alta) se le pide dejar Driver sin restricción, como Uber y
 * DoorDash. «Ahora no» vuelve al día siguiente.
 */
const AHORA = Date.parse('2026-12-07T12:00:00Z');

describe('C-BATERIA-AL-CONECTAR', () => {
  it('en Android con ahorro de batería, se pide al conectarse', () => {
    expect(
      debePedirBateria({ plataforma: 'android', optimizada: true, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(true);
  });
  it('sin ahorro de batería, en iPhone o en la web, no', () => {
    expect(
      debePedirBateria({ plataforma: 'android', optimizada: false, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(false);
    expect(
      debePedirBateria({ plataforma: 'ios', optimizada: true, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(false);
    expect(
      debePedirBateria({ plataforma: 'web', optimizada: true, ahoraNoEn: null, ahora: AHORA }),
    ).toBe(false);
  });
  it('«Ahora no» calla el pedido un día', () => {
    const hace = (h: number) => String(AHORA - h * 3_600_000);
    expect(
      debePedirBateria({
        plataforma: 'android',
        optimizada: true,
        ahoraNoEn: hace(3),
        ahora: AHORA,
      }),
    ).toBe(false);
    expect(
      debePedirBateria({
        plataforma: 'android',
        optimizada: true,
        ahoraNoEn: hace(25),
        ahora: AHORA,
      }),
    ).toBe(true);
  });
  it('se revisa al conectarse (general y por servicio), nunca en el alta', () => {
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio.match(/void bateria\.revisar\(\);/g)?.length).toBe(2);
    expect(inicio).toMatch(/<PedirBateria\s+visible=\{bateria\.ver && !hojaSinAvisos\.abierta\}/);
    const alta = readFileSync(join(__dirname, '..', 'grandes', 'Alta.tsx'), 'utf8');
    expect(alta).not.toMatch(/PedirBateria|bateria\.revisar/);
  });
});
