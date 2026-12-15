import { describe, expect, it } from 'vitest';
import {
  cargoTiempoExtra,
  estadoDelReloj,
  franjaDe,
  horasCobradas,
  horasValidas,
  inicioDelReloj,
  relojTexto,
  sumaHoras,
  type PreciosPorHoras,
} from './porHoras';

/**
 * C-POR-HORAS: las reglas aprobadas por Richard el 14 dic 2026, con los precios de El Vigía (que en
 * producción salen de la tarifa de la ciudad, no del código).
 */
const CARACAS = 'America/Caracas';
const T = { nocheDesdeH: 22, nocheHastaH: 6 };
const VIGIA: PreciosPorHoras = {
  dia: { conductor: 1200, cliente: 1380 },
  noche: { conductor: 1400, cliente: 1610 },
};
// 14 dic 2026 a las 3 pm en Venezuela (UTC-4) = 19:00 UTC.
const tarde = new Date('2026-12-14T19:00:00Z');
// 9 pm en Venezuela.
const nueve = new Date('2026-12-15T01:00:00Z');

describe('C-POR-HORAS: precio cerrado por horas enteras', () => {
  it('2 horas de día = 27,60 (el ejemplo aprobado)', () => {
    const h = horasCobradas({
      inicio: tarde,
      horas: 2,
      zonaHoraria: CARACAS,
      precios: VIGIA,
      tarifa: T,
    });
    expect(h.map((x) => x.franja)).toEqual(['dia', 'dia']);
    expect(sumaHoras(h)).toEqual({ conductor: 2400, cliente: 2760 });
  });

  it('3 horas de noche = 48,30', () => {
    const once = new Date('2026-12-15T03:00:00Z'); // 11 pm
    const h = horasCobradas({
      inicio: once,
      horas: 3,
      zonaHoraria: CARACAS,
      precios: VIGIA,
      tarifa: T,
    });
    expect(sumaHoras(h).cliente).toBe(4830);
  });

  it('si cruza las 10 pm, cada hora va con la tarifa de la franja en que EMPIEZA', () => {
    // 9 pm: la hora de 9 a 10 es de día; la de 10 a 11, de noche.
    const h = horasCobradas({
      inicio: nueve,
      horas: 2,
      zonaHoraria: CARACAS,
      precios: VIGIA,
      tarifa: T,
    });
    expect(h.map((x) => x.franja)).toEqual(['dia', 'noche']);
    expect(sumaHoras(h)).toEqual({ conductor: 2600, cliente: 2990 });
    // 9:30 pm: la primera empieza de día aunque termine de noche.
    const nueveYMedia = new Date(nueve.getTime() + 30 * 60_000);
    const h2 = horasCobradas({
      inicio: nueveYMedia,
      horas: 1,
      zonaHoraria: CARACAS,
      precios: VIGIA,
      tarifa: T,
    });
    expect(h2[0]?.franja).toBe('dia');
  });

  it('la noche termina a las 6 am', () => {
    expect(franjaDe(new Date('2026-12-15T09:59:00Z'), CARACAS, T)).toBe('noche'); // 5:59 am
    expect(franjaDe(new Date('2026-12-15T10:00:00Z'), CARACAS, T)).toBe('dia'); // 6:00 am
  });

  it('«Agregar 1 hora» empieza donde terminaba lo pagado', () => {
    const h = horasCobradas({
      inicio: nueve,
      horas: 1,
      desde: 1,
      zonaHoraria: CARACAS,
      precios: VIGIA,
      tarifa: T,
    });
    expect(h[0]).toMatchObject({ numero: 2, franja: 'noche', cliente: 1610 });
  });

  it('de 1 a 8 horas enteras; el panel puede bajar el máximo pero no pasar de 8', () => {
    expect(horasValidas(1, 8)).toBe(true);
    expect(horasValidas(8, 8)).toBe(true);
    expect(horasValidas(0, 8)).toBe(false);
    expect(horasValidas(9, 8)).toBe(false);
    expect(horasValidas(1.5, 8)).toBe(false);
    expect(horasValidas(9, 12)).toBe(false);
    expect(horasValidas(5, 4)).toBe(false);
  });
});

describe('C-POR-HORAS: el reloj', () => {
  const llego = new Date('2026-12-14T19:00:00Z');
  it('arranca cuando el cliente sube', () => {
    const sube = new Date(llego.getTime() + 4 * 60_000);
    expect(inicioDelReloj({ llegoEn: llego, iniciadoEn: sube, esperaMin: 10 })).toEqual(sube);
  });
  it('o al minuto 11 de la llegada si no ha salido', () => {
    const tarde11 = new Date(llego.getTime() + 25 * 60_000);
    expect(inicioDelReloj({ llegoEn: llego, iniciadoEn: tarde11, esperaMin: 10 })).toEqual(
      new Date(llego.getTime() + 10 * 60_000),
    );
    expect(inicioDelReloj({ llegoEn: llego, iniciadoEn: null, esperaMin: 10 })).toEqual(
      new Date(llego.getTime() + 10 * 60_000),
    );
  });
  it('sin llegada ni salida no ha arrancado', () => {
    expect(inicioDelReloj({ llegoEn: null, iniciadoEn: null, esperaMin: 10 })).toBeNull();
  });

  it('aviso a los 15 minutos, cortesía de 5 y luego cobro por minuto', () => {
    const base = { inicio: llego, horasTotales: 2, avisoMin: 15, cortesiaMin: 5 };
    const fin = llego.getTime() + 2 * 3_600_000;
    expect(estadoDelReloj({ ...base, ahora: new Date(fin - 16 * 60_000) }).porTerminar).toBe(false);
    expect(estadoDelReloj({ ...base, ahora: new Date(fin - 15 * 60_000) }).porTerminar).toBe(true);
    const cortesia = estadoDelReloj({ ...base, ahora: new Date(fin + 5 * 60_000) });
    expect([cortesia.enCortesia, cortesia.cobrandoExtra]).toEqual([true, false]);
    const extra = estadoDelReloj({ ...base, ahora: new Date(fin + 5 * 60_000 + 1000) });
    expect([extra.enCortesia, extra.cobrandoExtra]).toEqual([false, true]);
  });

  it('la cortesía no se cobra; cada minuto después, la hora entre 60', () => {
    expect(cargoTiempoExtra({ pasadoS: 300, cortesiaMin: 5, precioHora: VIGIA.dia }).cliente).toBe(
      0,
    );
    // 12 minutos pasados: 7 cobrados a 13,80 / 60 = 0,23 cada uno = 1,61.
    expect(cargoTiempoExtra({ pasadoS: 720, cortesiaMin: 5, precioHora: VIGIA.dia })).toEqual({
      minutos: 7,
      conductor: 140,
      cliente: 161,
    });
    // De noche: 16,10 / 60 = 0,27 el minuto (10 minutos = 2,68).
    expect(
      cargoTiempoExtra({ pasadoS: 900, cortesiaMin: 5, precioHora: VIGIA.noche }).cliente,
    ).toBe(268);
  });

  it('el texto del reloj', () => {
    expect(relojTexto(5076)).toBe('1:24:36');
    expect(relojTexto(59)).toBe('0:59');
  });
});
