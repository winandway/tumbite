import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard) — todos los países. Driver ve cada cancelación de sus
 * pasajeros con su estado: «Por cobrar» (lo recibe cuando el pasajero pague) o «Cobrado».
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-CANCELACION-JUSTA · Driver', () => {
  it('la lista lee lo del servidor y dice «Por cobrar» o «Cobrado», en los dos idiomas', () => {
    const s = leer('CancelacionesConductor.tsx');
    expect(s).toContain("'/datos/conductor/cancelaciones'");
    expect(s).toContain("'Cobrado' : 'Por cobrar'");
    expect(s).toContain("'Collected' : 'To collect'");
    expect(s).toContain('El pasajero no puede pedir otro viaje hasta pagarlo.');
  });

  it('está en «Mis viajes» del conductor', () => {
    expect(leer('MisViajesConductor.tsx')).toContain('<CancelacionesConductor />');
  });
});
