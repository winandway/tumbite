import { describe, expect, it } from 'vitest';
import { HITOS_PUNTOS, centipuntosDeComision, nivelDe } from './niveles';

// C-PUNTOS-POR-COMISION (6 dic 2026): un punto = 0,10 USD de comisión de Divoox pagada con el
// saldo; ocho hitos con nombre, premio y calidad mínima (docs/PUNTOS-Y-PREMIOS.md).
describe('puntos por comisión', () => {
  it('los ocho hitos con su premio y su calidad mínima', () => {
    expect(HITOS_PUNTOS.map((h) => [h.clave, h.puntos, h.premioCentavos, h.nivelMinimo])).toEqual([
      ['bronce', 2_000, 2_000, 'plata'],
      ['plata', 5_000, 3_000, 'plata'],
      ['oro', 10_000, 2_500, 'oro'],
      ['platino', 20_000, 5_000, 'oro'],
      ['diamante', 50_000, 15_000, 'diamante'],
      ['zafiro', 100_000, 25_000, 'diamante'],
      ['leyenda', 200_000, 50_000, 'diamante'],
      ['corona', 400_000, 100_000, 'diamante'],
    ]);
  });

  it('la comisión se vuelve puntos en centésimos, sin perder las carreras chicas', () => {
    expect(centipuntosDeComision(200, 10)).toBe(2_000);
    expect(centipuntosDeComision(11, 10)).toBe(110);
    expect(centipuntosDeComision(0, 10)).toBe(0);
    expect(centipuntosDeComision(-50, 10)).toBe(0);
    expect(centipuntosDeComision(200, 0)).toBe(0);
  });

  it('dice el nivel, cuánto falta y el premio del siguiente hito', () => {
    expect(nivelDe(0)).toMatchObject({
      clave: 'inicial',
      indice: 0,
      siguiente: { clave: 'bronce', faltan: 2_000, premioCentavos: 2_000 },
    });
    expect(nivelDe(2_000)).toMatchObject({ clave: 'bronce', indice: 1 });
    expect(nivelDe(12_000)).toMatchObject({
      clave: 'oro',
      siguiente: { clave: 'platino', faltan: 8_000, premioCentavos: 5_000 },
    });
    expect(nivelDe(400_000)).toMatchObject({ clave: 'corona', siguiente: null, avance: 1 });
    expect(nivelDe(-5).clave).toBe('inicial');
  });

  it('dice cuánto lleva del camino al siguiente hito', () => {
    expect(nivelDe(0).avance).toBe(0);
    expect(nivelDe(1_000).avance).toBe(0.5);
    expect(nivelDe(3_500).avance).toBe(0.5);
  });

  it('los premios salen de la configuración cuando el equipo los cambia', () => {
    const dobles = HITOS_PUNTOS.map((h) => ({ ...h, premioCentavos: h.premioCentavos * 2 }));
    expect(nivelDe(0, dobles).siguiente?.premioCentavos).toBe(4_000);
  });
});
