import { describe, expect, it } from 'vitest';
import {
  RECORDATORIO_INICIO as R,
  VIGILANCIA_NUEVA,
  llegoALaRecogida,
  metrosSinIniciar,
  vigilarInicio,
  type LecturaInicio,
} from './viajeSinIniciar';

/** C-INICIO-IMPOSIBLE-DE-OLVIDAR: cuándo suena «No has iniciado el viaje» y cuándo no. */
const RECOGIDA = { lat: 10.5, lng: -66.9 };
const aMetros = (m: number) => ({ lat: RECOGIDA.lat + m / 111_195, lng: RECOGIDA.lng });
const T0 = 1_000_000;

/** Pasa las lecturas en orden y devuelve cuántas veces sonó y cómo quedó. */
function rodar(
  lecturas: { m: number; s: number; v?: number | null; p?: number }[],
  llegada = RECOGIDA,
) {
  let v = VIGILANCIA_NUEVA;
  const sono: number[] = [];
  for (const x of lecturas) {
    const l: LecturaInicio = {
      ...aMetros(x.m),
      en: T0 + x.s * 1000,
      velocidad: x.v,
      precisionM: x.p ?? 10,
    };
    const r = vigilarInicio(v, l, { llegada, recogida: RECOGIDA });
    v = r.vigilancia;
    if (r.avisar) sono.push(x.s);
  }
  return { sono, v };
}

describe('C-INICIO-IMPOSIBLE-DE-OLVIDAR · el recordatorio', () => {
  it('suena al rodar 150 m o más con dos lecturas seguidas a velocidad de vehículo', () => {
    const r = rodar([
      { m: 0, s: 0, v: 0 },
      { m: 100, s: 10, v: 8 },
      { m: 160, s: 20, v: 8 },
      { m: 240, s: 30, v: 8 },
    ]);
    expect(r.sono).toEqual([30]);
    expect(r.v.rodando).toBe(true);
  });

  it('parado no suena, aunque esté lejos de donde marcó «Llegué»', () => {
    expect(rodar(Array.from({ length: 20 }, (_, i) => ({ m: 400, s: i * 10, v: 0 }))).sono).toEqual(
      [],
    );
  });

  it('caminando a la puerta (1,5 m/s) no suena', () => {
    expect(
      rodar(Array.from({ length: 40 }, (_, i) => ({ m: i * 15, s: i * 10, v: 1.5 }))).sono,
    ).toEqual([]);
    // Sin velocidad del GPS se mide por lo recorrido: igual no suena.
    expect(
      rodar(Array.from({ length: 40 }, (_, i) => ({ m: i * 15, s: i * 10, v: null }))).sono,
    ).toEqual([]);
  });

  it('un salto del GPS (lejos y de vuelta, o lejos y quieto) no suena', () => {
    expect(
      rodar([
        { m: 0, s: 0, v: null },
        { m: 900, s: 5, v: null },
        { m: 0, s: 10, v: null },
        { m: 0, s: 15, v: null },
      ]).sono,
    ).toEqual([]);
    expect(
      rodar([
        { m: 0, s: 0, v: null },
        { m: 900, s: 5, v: null },
        { m: 900, s: 10, v: null },
        { m: 900, s: 15, v: null },
      ]).sono,
    ).toEqual([]);
  });

  it('una lectura con más de 50 m de error no cuenta', () => {
    expect(
      rodar(Array.from({ length: 10 }, (_, i) => ({ m: 200 + i * 80, s: i * 10, v: 8, p: 90 })))
        .sono,
    ).toEqual([]);
  });

  it('sin velocidad del GPS (iPhone parado manda -1) la mide con lo recorrido', () => {
    expect(
      rodar(Array.from({ length: 6 }, (_, i) => ({ m: i * 80, s: i * 10, v: -1 }))).sono,
    ).toEqual([30]);
  });

  it('se repite cada 30 segundos y como mucho cuatro veces', () => {
    const r = rodar(Array.from({ length: 400 }, (_, i) => ({ m: 160 + i * 10, s: i, v: 10 })));
    expect(r.sono).toHaveLength(R.maximo);
    r.sono.forEach((s, i) => {
      if (i) expect(s - (r.sono.at(i - 1) ?? 0)).toBeGreaterThanOrEqual(R.cadaMs / 1000);
    });
  });

  it('en un semáforo la franja sigue pero no suena; al volver al punto se va', () => {
    const base = [
      { m: 160, s: 0, v: 8 },
      { m: 240, s: 10, v: 8 },
    ];
    const parado = rodar([
      ...base,
      ...Array.from({ length: 9 }, (_, i) => ({ m: 250, s: 20 + i * 10, v: 0 })),
    ]);
    expect(parado.sono).toEqual([10]);
    expect(parado.v.rodando).toBe(true);
    expect(rodar([...base, { m: 20, s: 60, v: 5 }]).v.rodando).toBe(false);
  });

  it('«Llegué» lejos y va hacia la recogida: no suena; si pasa por ella y sigue de largo, sí', () => {
    const lejos = aMetros(-2000);
    const hacia = Array.from({ length: 20 }, (_, i) => ({ m: -2000 + i * 100, s: i * 10, v: 10 }));
    expect(rodar(hacia, lejos).sono).toEqual([]);
    const sigue = Array.from({ length: 6 }, (_, i) => ({ m: i * 100, s: 200 + i * 10, v: 10 }));
    expect(rodar([...hacia, ...sigue], lejos).sono).toEqual([230]);
  });

  it('mide desde donde marcó «Llegué» y sabe si estuvo en la recogida', () => {
    expect(metrosSinIniciar(aMetros(500), { llegada: RECOGIDA, recogida: RECOGIDA })).toBe(500);
    expect(metrosSinIniciar(aMetros(500), { llegada: RECOGIDA, recogida: null })).toBe(500);
    expect(llegoALaRecogida({ distanciaM: 120, precisionM: 10 })).toBe(true);
    expect(llegoALaRecogida({ distanciaM: 260, precisionM: 80 })).toBe(true);
    expect(llegoALaRecogida({ distanciaM: 260, precisionM: 10 })).toBe(false);
    expect(llegoALaRecogida({ distanciaM: null, precisionM: null })).toBe(false);
  });
});
