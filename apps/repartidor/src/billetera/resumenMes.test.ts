import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { nombrarMovimiento } from '@tumbite/compartido';
import { etiquetaMovimiento } from './etiquetaMovimiento';
import { resumenDelMes } from './resumenMes';

/**
 * C-PROMO-PASADA-A-SALDO (12 dic 2026, Gerencia). El caso real: tres carreras pagadas con la promoción
 * del pasajero (1,44 + 3,14 + 1,53) y dos pasos al saldo para comisiones. La app decía «Ganado este
 * mes 6,11», «Disponible 0,00» y dos «Ajuste» sin explicar: el conductor creyó que le debían efectivo.
 */
const CASO = [
  { monto: 144, concepto: 'regalo', fecha: '2026-12-06 22:34:54', origen: 'saldo_divoox' },
  { monto: 314, concepto: 'regalo', fecha: '2026-12-07 00:22:33', origen: 'saldo_divoox' },
  { monto: -458, concepto: 'ajuste', fecha: '2026-12-07 13:47:22', origen: 'regalo_a_saldo' },
  { monto: 153, concepto: 'regalo', fecha: '2026-12-08 17:56:31', origen: 'saldo_divoox' },
  { monto: -153, concepto: 'ajuste', fecha: '2026-12-09 18:06:01', origen: 'regalo_a_saldo' },
];

describe('C-PROMO-PASADA-A-SALDO · Ganancias de Driver', () => {
  it('lo pasado al saldo para comisiones no se suma como retirable', () => {
    expect(resumenDelMes(CASO, '2026-12')).toEqual({
      ganado: 611,
      pasadoASaldo: 611,
      ganadoRetirable: 0,
      propinas: 0,
      retirado: 0,
    });
    // Sin pasos al saldo, todo lo ganado es para retirar.
    expect(resumenDelMes(CASO.slice(0, 2), '2026-12')).toMatchObject({
      ganado: 458,
      pasadoASaldo: 0,
      ganadoRetirable: 458,
    });
  });

  it('la anulación no infla lo ganado ni devuelve un traspaso al saldo', () => {
    const m = {
      fecha: '2026-12-12 01:30:00',
      monto: 150,
      concepto: 'ajuste' as const,
      origen: 'anulacion_cancelacion',
    };
    expect(resumenDelMes([...CASO, m], '2026-12')).toMatchObject({
      ganado: 611,
      pasadoASaldo: 611,
      ganadoRetirable: 0,
    });
    for (const idioma of ['es', 'en'] as const) {
      const titulo =
        idioma === 'es'
          ? 'Te devolvimos el cargo de una cancelación'
          : 'We refunded a cancellation fee';
      expect(etiquetaMovimiento(m, idioma)).toBe(titulo);
      expect(nombrarMovimiento(m, idioma)?.titulo).toBe(titulo);
    }
  });

  it('el traslado de ganancias no afirma que hubo promoción sin conocer su origen', () => {
    const m = { ...CASO[2]!, concepto: 'ajuste' as const };
    for (const idioma of ['es', 'en'] as const) {
      const titulo = etiquetaMovimiento(m, idioma);
      expect(titulo).not.toMatch(/promoci[oó]n|promotion/i);
      expect(nombrarMovimiento(m, idioma)?.explicacion).not.toMatch(/promoci[oó]n|promotion/i);
      expect(titulo).toMatch(/comisiones|commissions/i);
      expect(nombrarMovimiento(m, idioma)?.titulo).toBe(titulo);
      expect(nombrarMovimiento(m, idioma)?.explicacion).toMatch(/no se perdió|not lost/);
      // Un ajuste sin origen conocido tampoco sale «Ajuste» ni «Adjustment» solo.
      expect(etiquetaMovimiento({ monto: -100, concepto: 'ajuste' }, idioma)).toMatch(/Divoox/);
    }
  });

  it('la pantalla usa esta pieza y explica la regla donde se ve el cero', () => {
    const fuente = readFileSync(new URL('../Billetera.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain('resumenDelMes(');
    expect(fuente).toContain('billetera-regla-promo');
    expect(fuente).toContain('t.ganadoRetirable');
  });
});

it('el resumen distingue un traslado y deja claro que incluye retiros pendientes', () => {
  const f = readFileSync(new URL('../Billetera.tsx', import.meta.url), 'utf8');
  expect(f).not.toMatch(
    /una promoción de Divoox|a Divoox promotion|Con promoción, en tu saldo|With a promotion, in your balance/,
  );
  expect(f).toContain('Retiros del mes, incluidos los pendientes');
  expect(f).toContain('Withdrawals this month, including pending requests');
});
it('el máximo para cobrar en efectivo se explica antes de pedir un código', () => {
  const f = readFileSync(new URL('../grandes/CobrarEfectivo.tsx', import.meta.url), 'utf8');
  expect(f).toContain('Máximo en efectivo ahora');
  expect(f).toContain('Current cash limit');
  expect(f).toContain('e.maximo < e.ganancias');
});
