import { errorCelularServidor, errorNombre } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { nombreDePrueba, nombreLimpio } from '../../../e2e/recorrido/nombreDePrueba';
import { AGENTE_GUION } from './rutas/diagnosticoAgente';

/**
 * Candado C-GUIONES-CUMPLEN-REGLAS (30 nov 2026): los datos de los recorridos de punta a punta pasan las
 * MISMAS reglas que una persona real (C-CASILLA-CON-SU-TIPO). Desde el 27 nov las vistas previas
 * fallaban en el Agente Divoox («Ese número no existe en ese país», con +58 000…) y en A2, control
 * dual, NXT-3b y autorización vencida («Escribe tu nombre como en tu cédula…», con «Soporte A2 x7k1»).
 * Se arreglaron los datos, nunca la regla.
 */
describe('C-GUIONES-CUMPLEN-REGLAS', () => {
  it('el celular del conductor del guion del Agente es un celular válido de su país', () => {
    expect(errorCelularServidor(AGENTE_GUION.telefono)).toBeNull();
  });

  it('los nombres escritos a mano en los guiones quedan como nombre y apellido válidos', () => {
    for (const n of [
      'Soporte A2 x7k1',
      'Soporte Pide 9f3a',
      'Soporte Firma 0b2c',
      'Soporte Cupón 3f9a',
      'Soporte av-cancelada 1z2y',
      'X 12',
      '1234',
    ])
      expect(errorNombre(nombreLimpio(n), 'es', true), n).toBeNull();
  });

  it('los nombres armados desde el código del guion también', () => {
    for (const q of ['cliente.a2', 'soporte.pide', 'rest.dual', 'staff3', 'x'])
      expect(errorNombre(nombreDePrueba(q), 'es', true), q).toBeNull();
  });
});
