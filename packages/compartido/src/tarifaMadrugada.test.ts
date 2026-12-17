import { describe, expect, it } from 'vitest';
import {
  type DesgloseViaje,
  MADRUGADA_DESDE_H,
  MADRUGADA_HASTA_H,
  conRecargoNoche,
  esquemaTarifaViaje,
  franjaDePrecio,
  recargoPbDeLaHora,
} from './viajes';

/**
 * C-TARIFA-MADRUGADA (17 dic 2026, Richard: «en el día $3 y después de las 12 de la noche… 5») —
 * todos los países; la enciende cada ciudad. La madrugada va de 0:00 (incluida) a 5:00 (sin incluir)
 * en la hora de la ciudad. Sin madrugada configurada, nada cambia: la madrugada es noche.
 */
const CARACAS = 'America/Caracas'; // UTC-4 todo el año
const enVenezuela = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 17, h + 4, m));
const dg = (total: number): DesgloseViaje => ({
  base: 0,
  distancia: 0,
  tiempo: 0,
  ajusteMinimo: 0,
  dinamico: 0,
  cargoFijo: 0,
  redondeo: 0,
  total,
});
const base = esquemaTarifaViaje.parse({
  base: 0,
  porKm: 46,
  porMinuto: 0,
  minimo: 100,
  esperaGratisS: 180,
  porMinutoEspera: 5,
  cancelacionGratisS: 120,
  cargoCancelacion: 0,
  cargoNoSePresento: 0,
  topeDinamicoPb: 10_000,
  redondeo: 1,
  recargoNochePb: 3000,
});

describe('C-TARIFA-MADRUGADA', () => {
  it('la madrugada por defecto es de 0 a 5 (el estándar del mercado)', () => {
    expect([MADRUGADA_DESDE_H, MADRUGADA_HASTA_H]).toEqual([0, 5]);
  });

  it('las fronteras: 23:59 noche, 0:00 madrugada, 4:59 madrugada, 5:00 noche, 6:00 día', () => {
    const f = (h: number, m = 0) => franjaDePrecio(enVenezuela(h, m), CARACAS, base, true);
    expect(f(23, 59)).toBe('noche');
    expect(f(0)).toBe('madrugada');
    expect(f(4, 59)).toBe('madrugada');
    expect(f(5)).toBe('noche');
    expect(f(6)).toBe('dia');
    expect(f(14)).toBe('dia');
  });

  it('sin madrugada en el viaje, la madrugada es noche (nada cambia para las demás ciudades)', () => {
    expect(franjaDePrecio(enVenezuela(1), CARACAS, base, false)).toBe('noche');
    expect(recargoPbDeLaHora(enVenezuela(1), CARACAS, base)).toBe(3000);
    expect(conRecargoNoche(dg(300), base, enVenezuela(1), CARACAS).total).toBe(390);
  });

  it('con recargo de madrugada: en la madrugada ese, fuera de ella el de la noche; la hora es la de la ciudad', () => {
    const t = { ...base, recargoMadrugadaPb: 6667 };
    expect(conRecargoNoche(dg(300), t, enVenezuela(1), CARACAS).total).toBe(500);
    expect(conRecargoNoche(dg(300), t, enVenezuela(22), CARACAS).total).toBe(390);
    expect(conRecargoNoche(dg(300), t, enVenezuela(14), CARACAS).total).toBe(300);
    // 01:00 en Venezuela son las 05:00 en UTC: si se usara la hora UTC sería noche, no madrugada.
    expect(recargoPbDeLaHora(enVenezuela(1), CARACAS, t)).toBe(6667);
  });

  it('las horas de la madrugada son de cada ciudad (de 23 a 4, por ejemplo)', () => {
    const t = { ...base, recargoMadrugadaPb: 5000, madrugadaDesdeH: 23, madrugadaHastaH: 4 };
    expect(recargoPbDeLaHora(enVenezuela(23), CARACAS, t)).toBe(5000);
    expect(recargoPbDeLaHora(enVenezuela(3, 59), CARACAS, t)).toBe(5000);
    expect(recargoPbDeLaHora(enVenezuela(4), CARACAS, t)).toBe(3000);
  });
});
