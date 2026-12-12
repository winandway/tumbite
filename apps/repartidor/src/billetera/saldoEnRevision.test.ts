import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { textoSaldoEnRevision } from './saldoEnRevision';
import { textosDriver } from '../piezas/textos';

/**
 * C-REGALO-EN-REVISION-VISIBLE y C-RESUMEN-SALDO-DIVOOX (9 dic 2026, Richard) — todos los países con
 * Saldo Divoox.
 */
const S = {
  monto: 284,
  moneda: 'USD',
  detalle: {
    es: 'terminó a 676 m del destino',
    en: 'it ended 0.4 mi from the destination',
  },
};

describe('C-REGALO-EN-REVISION-VISIBLE: el conductor ve lo que está en revisión', () => {
  it('dice cuánto, por qué y que le avisamos, en los dos idiomas', () => {
    expect(textoSaldoEnRevision(S, 'es')).toBe(
      '$2.84 del Saldo Divoox de esta carrera está en revisión: terminó a 676 m del destino. Te avisamos al aprobarlo.',
    );
    expect(textoSaldoEnRevision(S, 'en')).toBe(
      '$2.84 of Divoox Balance from this trip is under review: it ended 0.4 mi from the destination. We’ll let you know when it’s approved.',
    );
  });
  it('sale en el detalle de la carrera y en Ganancias', () => {
    const viajes = readFileSync(
      new URL('../viajes/MisViajesConductor.tsx', import.meta.url),
      'utf8',
    );
    expect(viajes).toContain('textoSaldoEnRevision(');
    const inicio = readFileSync(new URL('../Inicio.tsx', import.meta.url), 'utf8');
    expect(inicio).toContain('saldoDivooxEnRevision');
    expect(inicio).toContain('textoSaldoEnRevision(');
  });
});

describe('C-RESUMEN-SALDO-DIVOOX: el resumen de la semana no habla de «regalos de Divoox»', () => {
  it('dice que lo pagaron pasajeros con su Saldo Divoox', () => {
    expect(textosDriver('es').incluyeRegalos.replace('{monto}', '$14.72')).toBe(
      'Incluye $14.72 que pagaron pasajeros con su Saldo Divoox',
    );
    expect(textosDriver('en').incluyeRegalos.replace('{monto}', '$14.72')).toBe(
      'Includes $14.72 paid by riders with their Divoox Balance',
    );
  });
});
