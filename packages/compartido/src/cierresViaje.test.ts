import { describe, expect, it } from 'vitest';
import { causaCierreViaje, textoCierreViaje } from './cierresViaje';

describe('C-CIERRES-A-LA-VISTA: por qué terminó un viaje', () => {
  it('la causa sale del estado, quién lo cerró y en qué etapa', () => {
    expect(
      causaCierreViaje({ estado: 'terminado', ultimoActor: 'conductor', desde: 'en_curso' }),
    ).toBe('completado');
    expect(
      causaCierreViaje({ estado: 'cancelado', ultimoActor: 'cliente', desde: 'buscando' }),
    ).toBe('pasajero_buscando');
    expect(
      causaCierreViaje({ estado: 'cancelado', ultimoActor: 'cliente', desde: 'asignado' }),
    ).toBe('pasajero_asignado');
    expect(
      causaCierreViaje({ estado: 'cancelado', ultimoActor: 'cliente', desde: 'conductor_llego' }),
    ).toBe('pasajero_llego');
    expect(
      causaCierreViaje({ estado: 'cancelado', ultimoActor: 'soporte', desde: 'buscando' }),
    ).toBe('soporte');
    expect(
      causaCierreViaje({ estado: 'no_show', ultimoActor: 'conductor', desde: 'conductor_llego' }),
    ).toBe('no_show');
    expect(
      causaCierreViaje({ estado: 'sin_conductor', ultimoActor: 'sistema', desde: 'buscando' }),
    ).toBe('sin_conductor');
    expect(
      causaCierreViaje({ estado: 'buscando', ultimoActor: 'sistema', desde: null }),
    ).toBeNull();
  });

  it('el texto dice cuántos conductores lo recibieron', () => {
    const base = { segundos: 42, rechazaron: 0, vencieron: 0, km: null };
    expect(textoCierreViaje({ ...base, causa: 'pasajero_buscando', avisados: 0 }, 'es')).toBe(
      'Lo canceló el pasajero a los 42 s buscando conductor · no le llegó a ningún conductor cerca.',
    );
    expect(
      textoCierreViaje({ ...base, causa: 'pasajero_buscando', avisados: 2, vencieron: 2 }, 'es'),
    ).toContain('le llegó a 2 conductores, 2 lo rechazaron o lo dejaron vencer');
    expect(
      textoCierreViaje(
        { ...base, causa: 'pasajero_asignado', avisados: 1, km: 1.4, segundos: 9 },
        'en',
      ),
    ).toBe('The rider canceled 9 s after a driver accepted (1.4 km away).');
  });
});
