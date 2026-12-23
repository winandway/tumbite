import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-FRANJA-SIN-RED-VUELVE (23 dic 2026, prueba en el emulador de Gerencia) — todos los países, las
 * tres apps (la pieza es compartida). La franja «No pudimos conectarnos» de la puerta del celular se
 * quedaba pegada al volver la señal (solo se iba reiniciando la app), tapaba la hora y empujaba la
 * pantalla. Ahora reintenta sola mientras está a la vista (sondeo con espera creciente, que pregunta
 * ya al volver la red o la app) y respeta el borde de arriba. Vista en ROJO antes del arreglo.
 */
const fuente = readFileSync(join(__dirname, 'PuertaTelefono.tsx'), 'utf8');
const sinRed = fuente.slice(
  fuente.indexOf('function FranjaSinRed'),
  fuente.indexOf('function Listo'),
);

describe('C-FRANJA-SIN-RED-VUELVE · la franja sin red se va sola', () => {
  it('sin red, la puerta vuelve a mirar sola (sondeo activo solo en ese estado)', () => {
    expect(fuente).toMatch(/useSondeo\(\s*mirar,[\s\S]{0,80}estado === 'sinRed'/);
    // mirar dice si falló, para que el sondeo espere más con cada fallo.
    expect(fuente).toMatch(/const mirar = useCallback\(async \(\): Promise<boolean>/);
  });

  it('la franja respeta el borde de arriba (no tapa la hora)', () => {
    expect(sinRed).toMatch(/useSafeAreaInsets\(\)\.top/);
  });
});
