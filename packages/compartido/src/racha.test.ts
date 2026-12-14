import { describe, expect, it } from 'vitest';
import {
  RACHA_FABRICA,
  canjeDeViaje,
  centavosDe,
  cerrarDia,
  fechaYHoraEn,
  horaCuenta,
  multiplicadorDelDia,
  pierdeElDia,
  relojRegresivo,
  resumenDia,
  semanaHasta,
  textoMultiplicadorRacha,
  topeDelMes,
} from './racha';
import { HITOS_PUNTOS, escaleraRangos } from './niveles';

/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia): la racha premia estar conectado con centavos de
 * descuento en la comisión. Estas pruebas fijan las reglas del encargo, cifra por cifra.
 */
const hora = (h: number, minutos: number, ofertas = 0, malas = 0, perdidos = 0) => ({
  hora: h,
  minutos,
  perdidos,
  ofertas,
  malas,
});

describe('C-RACHA-DIVOOX: la hora válida', () => {
  it('1 centavo por hora, contado por minutos', () => {
    expect(resumenDia([hora(8, 60)], 1).milicentavos).toBe(1000);
    expect(resumenDia([hora(8, 30)], 1).milicentavos).toBe(500);
    expect(resumenDia([hora(8, 1)], 1).milicentavos).toBe(16);
  });

  it('una hora con más del 50 % de ofertas rechazadas o vencidas no cuenta; el 50 % justo sí', () => {
    expect(horaCuenta(4, 2)).toBe(true);
    expect(horaCuenta(4, 3)).toBe(false);
    expect(horaCuenta(0, 0)).toBe(true);
    const d = resumenDia([hora(8, 60, 4, 3), hora(9, 60, 2, 1)], 1);
    expect(d.minutosValidos).toBe(60);
    expect(d.milicentavos).toBe(1000);
  });

  it('cuatro horas válidas cumplen el día; tres horas y 59 minutos no', () => {
    const cuatro = [hora(8, 60), hora(9, 60), hora(10, 60), hora(11, 60)];
    expect(resumenDia(cuatro, 1).cumplido).toBe(true);
    expect(resumenDia([...cuatro.slice(0, 3), hora(11, 59)], 1).cumplido).toBe(false);
  });

  it('lo perdido no da centavos pero sus horas sí cuentan para el día', () => {
    const d = resumenDia(
      [hora(8, 60, 0, 0, 60), hora(9, 60, 0, 0, 60), hora(10, 60), hora(11, 60)],
      1,
    );
    expect(d.cumplido).toBe(true);
    expect(d.milicentavos).toBe(2000);
  });
});

describe('C-RACHA-DIVOOX: multiplicador, bonos y protector', () => {
  it('×1 los días 1 y 2, ×1,2 los 3 y 4, ×1,5 los 5 y 6 y ×2 desde el 7', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 30].map((n) => multiplicadorDelDia(n))).toEqual([
      1000, 1000, 1200, 1200, 1500, 1500, 2000, 2000,
    ]);
    expect(resumenDia([hora(8, 60)], 7).milicentavos).toBe(2000);
    expect(textoMultiplicadorRacha(1200, 'es')).toBe('×1,2');
    expect(textoMultiplicadorRacha(1500, 'en')).toBe('×1.5');
  });

  it('bonos de 2, 5 y 30 centavos al llegar a 3, 7 y 30 días', () => {
    let e = { dias: 0, mejor: 0, protectores: 0 };
    const bonos: number[] = [];
    for (let i = 0; i < 30; i++) {
      const c = cerrarDia(e, true);
      if (c.bonoCentavos) bonos.push(c.dias, c.bonoCentavos);
      e = c;
    }
    expect(bonos).toEqual([3, 2, 7, 5, 30, 30]);
    expect(e.dias).toBe(30);
  });

  it('el día de descanso protegido se gana al completar 7 días y salva un día sin las 4 horas', () => {
    let e = { dias: 6, mejor: 6, protectores: 0 };
    const siete = cerrarDia(e, true);
    expect(siete).toMatchObject({ dias: 7, protectores: 1, protectorGanado: true });
    e = siete;
    const falla = cerrarDia(e, false);
    expect(falla).toMatchObject({ dias: 7, protectores: 0, resultado: 'protegido' });
    expect(cerrarDia(falla, false)).toMatchObject({ dias: 0, resultado: 'roto', mejor: 7 });
  });

  it('un protector por semana: guardado, no se acumula', () => {
    expect(cerrarDia({ dias: 13, mejor: 13, protectores: 1 }, true)).toMatchObject({
      dias: 14,
      protectores: 1,
      protectorGanado: false,
    });
  });

  it('un día sin las 4 horas y sin protector vuelve la racha a 0', () => {
    expect(cerrarDia({ dias: 4, mejor: 4, protectores: 0 }, false)).toMatchObject({
      dias: 0,
      mejor: 4,
      resultado: 'roto',
    });
  });

  it('lo ganado se acredita en centavos enteros', () => {
    expect(centavosDe(4800)).toBe(5);
    expect(centavosDe(4400)).toBe(4);
    expect(centavosDe(-5)).toBe(0);
  });
});

describe('C-RACHA-DIVOOX: perder lo de hoy', () => {
  it('desconectarse él mismo 26 minutos pierde el día; 25 no', () => {
    const base = { motivo: 'conductor', sigueDesconectado: true, asegurado: false };
    expect(pierdeElDia({ ...base, minutosDesconectado: 26 })).toBe(true);
    expect(pierdeElDia({ ...base, minutosDesconectado: 25 })).toBe(false);
  });

  it('una caída de señal (o lo que el servidor no sabe de quién fue) no pierde nada', () => {
    for (const motivo of ['sin_senal', 'sin_motivo', 'ofertas_sin_respuesta', 'equipo'])
      expect(
        pierdeElDia({
          motivo,
          minutosDesconectado: 300,
          sigueDesconectado: true,
          asegurado: false,
        }),
      ).toBe(false);
  });

  it('si volvió a conectarse o el día ya estaba guardado, no pierde', () => {
    const base = { motivo: 'conductor', minutosDesconectado: 90 };
    expect(pierdeElDia({ ...base, sigueDesconectado: false, asegurado: false })).toBe(false);
    expect(pierdeElDia({ ...base, sigueDesconectado: true, asegurado: true })).toBe(false);
  });

  it('la cuenta regresiva', () => {
    expect(relojRegresivo(23 * 60 + 59)).toBe('23:59');
    expect(relojRegresivo(5)).toBe('0:05');
    expect(relojRegresivo(-3)).toBe('0:00');
  });
});

describe('C-RACHA-DIVOOX: el canje', () => {
  it('el canje NUNCA pasa del 50 % de la comisión del viaje', () => {
    for (const comision of [1, 2, 3, 15, 99, 100, 101, 250, 1_000])
      for (const saldo of [0, 1, 7, 50, 10_000]) {
        const c = canjeDeViaje({
          comisionCentavos: comision,
          saldoCentavos: saldo,
          topeRestanteCentavos: 1e9,
        });
        expect(c * 2).toBeLessThanOrEqual(comision);
        expect(c).toBeLessThanOrEqual(saldo);
        expect(Number.isInteger(c)).toBe(true);
      }
    // Aunque la ciudad configure más, el servidor nunca deja pasar del 50 %.
    expect(
      canjeDeViaje({
        comisionCentavos: 100,
        saldoCentavos: 100,
        topeRestanteCentavos: 1e9,
        cfg: { ...RACHA_FABRICA, canjePct: 90 },
      }),
    ).toBe(50);
  });

  it('respeta lo que queda del tope del mes de la ciudad', () => {
    expect(
      canjeDeViaje({ comisionCentavos: 100, saldoCentavos: 100, topeRestanteCentavos: 7 }),
    ).toBe(7);
    expect(
      canjeDeViaje({ comisionCentavos: 100, saldoCentavos: 100, topeRestanteCentavos: -3 }),
    ).toBe(0);
    expect(topeDelMes(1_701)).toBe(850);
  });
});

describe('C-RACHA-DIVOOX: fechas de la ciudad', () => {
  it('la semana son los 7 días que terminan hoy', () => {
    expect(semanaHasta('2026-12-14')).toEqual([
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
    ]);
  });

  it('día y hora en Caracas (UTC-4)', () => {
    expect(fechaYHoraEn('America/Caracas', new Date('2026-12-15T02:30:00Z'))).toEqual({
      dia: '2026-12-14',
      hora: 22,
    });
  });
});

describe('C-BARRA-RANGOS: la escalera de premios de rango', () => {
  const estados = (p: number) => escaleraRangos(p).map((e) => e.estado);

  it('con 0 puntos: Bronce se está llenando (vacío) y el resto en gris', () => {
    const e = escaleraRangos(0);
    expect(e).toHaveLength(HITOS_PUNTOS.length);
    expect(e[0]).toMatchObject({ clave: 'bronce', estado: 'siguiente', avance: 0, faltan: 2_000 });
    expect(
      estados(0)
        .slice(1)
        .every((x) => x === 'pendiente'),
    ).toBe(true);
  });

  it('con 1.999 puntos: Bronce casi lleno, le falta 1 punto', () => {
    const e = escaleraRangos(1_999);
    expect(e[0]).toMatchObject({ clave: 'bronce', estado: 'siguiente', faltan: 1 });
    expect(e[0]!.avance).toBeCloseTo(0.9995);
    expect(e[1]!.estado).toBe('pendiente');
  });

  it('con 2.000 puntos: Bronce ganado con su check y Plata empieza a llenarse desde Bronce', () => {
    const e = escaleraRangos(2_000);
    expect(e[0]).toMatchObject({ clave: 'bronce', estado: 'ganado', avance: 1, faltan: 0 });
    expect(e[1]).toMatchObject({ clave: 'plata', estado: 'siguiente', avance: 0, faltan: 3_000 });
    expect(estados(2_000).filter((x) => x === 'siguiente')).toHaveLength(1);
  });

  it('el premio de cada rango es el de la configuración, no uno fijo', () => {
    const hitos = HITOS_PUNTOS.map((h) => ({ ...h, premioCentavos: h.puntos }));
    expect(escaleraRangos(0, hitos).map((e) => e.premioCentavos)).toEqual(
      HITOS_PUNTOS.map((h) => h.puntos),
    );
  });

  it('con todo ganado no queda ningún siguiente', () => {
    expect(estados(1_000_000).every((x) => x === 'ganado')).toBe(true);
  });
});
