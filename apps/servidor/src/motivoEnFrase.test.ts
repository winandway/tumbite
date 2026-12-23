import { describe, expect, it } from 'vitest';
import { motivoEnFrase } from './motivoEnFrase';

/**
 * C-MOTIVO-SIN-DOBLE-PUNTO (23 dic 2026) — todos los países. El aviso de una recarga rechazada salía
 * con doble punto: «…: Revisa la referencia.. Corrígelo y envíalo de nuevo.».
 */
describe('C-MOTIVO-SIN-DOBLE-PUNTO: el motivo dentro de una frase lleva un solo cierre', () => {
  it('quita el punto final del motivo y pone uno solo', () => {
    expect(motivoEnFrase('Revisa la referencia.')).toBe('Revisa la referencia.');
    expect(motivoEnFrase('Revisa la referencia..')).toBe('Revisa la referencia.');
    expect(motivoEnFrase('  Revisa la referencia .  ')).toBe('Revisa la referencia.');
    expect(motivoEnFrase('No aparece en mi banco')).toBe('No aparece en mi banco.');
  });

  it('respeta «?», «!», «…» y «...» sin sumarles un punto', () => {
    expect(motivoEnFrase('¿Seguro que es de Banesco?')).toBe('¿Seguro que es de Banesco?');
    expect(motivoEnFrase('¡El monto no cuadra!')).toBe('¡El monto no cuadra!');
    expect(motivoEnFrase('Llegó otro monto…')).toBe('Llegó otro monto…');
    expect(motivoEnFrase('Llegó otro monto...')).toBe('Llegó otro monto...');
  });
});
