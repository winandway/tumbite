import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-GANANCIA-EN-VERDE (Richard, 15 dic 2026; todos los países): «todo número de ganancia va SIEMPRE en
 * verde», sobre una tarjeta verde suave como una billetera. En Driver, el total de «Ganancias», el
 * desglose (base, propinas, total) y lo que ganó en cada pedido salían en negro.
 */
const leer = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8');

describe('las ganancias de Driver van en verde', () => {
  it('el total del periodo, en verde sobre su tarjeta verde suave', () => {
    const f = leer('Inicio.tsx');
    expect(f).toMatch(
      /testID="ganancias-tarjeta-total"[\s\S]{0,120}backgroundColor: COLOR\.exitoSuave/,
    );
    expect(f).toMatch(
      /testID="ganancias-total"\s+numberOfLines=\{1\}\s+adjustsFontSizeToFit\s+style=\{\{ fontSize: 34, fontWeight: .800., color: C\.exito/,
    );
  });
  it('el desglose y lo de cada pedido, en verde', () => {
    const f = leer('grandes/Ganancias.tsx');
    expect(f).toContain("estiloMonto={{ color: C.exito, fontWeight: fuerte ? '900' : '700' }}");
    expect(f).toMatch(/color: C\.exito \}\} testID="ganancia-pedido"/);
  });
  it('la píldora de lo ganado hoy, arriba del mapa, en verde sobre verde suave', () => {
    const f = readFileSync(
      join(import.meta.dirname, '..', '..', '..', 'packages', 'movil', 'src', 'driverKit.tsx'),
      'utf8',
    );
    const pildora = f.slice(f.indexOf('export function PildoraGanancias('));
    expect(pildora.slice(0, 1500)).toContain('backgroundColor: COLOR.exitoSuave');
    expect(pildora.slice(0, 1500)).toContain('color: COLOR.exito }}>{monto}');
  });
});
