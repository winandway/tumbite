import { describe, expect, it } from 'vitest';
import { lecturasNuevas, MAX_PUNTOS_LOTE, relojParaSalto } from './recorridoGps';

describe('C-SALTO-TRAS-CORTE · intervalo reservado al punto admitido', () => {
  const t = 1_800_000_000_000;
  const inicio = t - 120_000;
  const punto = {
    lat: 3.1234567,
    lng: -2.7654321,
    instanteGps: t - 86_493,
    enviadaEn: t + 641,
    edadMs: 87_134,
  };
  const sesion = 'sesion-sintetica';
  const reloj = relojParaSalto(punto, t + 523, 'viaje', 'conductor', sesion)!;
  const previa = reloj.registrar(1, inicio)!;
  const dato = JSON.stringify(previa);

  it('acota el avance por los tres tiempos y nunca concede el adelanto del celular', () => {
    const actual = { ...punto, instanteGps: t + 4568, enviadaEn: t + 4577, edadMs: 7 };
    expect(actual.instanteGps - punto.instanteGps).toBe(91_061);
    const siguiente = relojParaSalto(actual, t + 4437, 'viaje', 'conductor', sesion)!;
    expect(siguiente.intervalo(1, inicio, dato)).toBe(91_041);
    expect(siguiente.intervalo(2, inicio, dato)).toBeNull();
    expect(siguiente.intervalo(1, inicio + 1000, dato)).toBeNull();
    expect(siguiente.intervalo(1, inicio, null)).toBeNull();
    expect(reloj.registrar(1, t)).toBeUndefined();
    for (const [viaje, conductor, cuenta] of [
      ['otro', 'conductor', sesion],
      ['viaje', 'otro', sesion],
      ['viaje', 'conductor', 'otra'],
    ] as const) {
      const otro = relojParaSalto(actual, t + 4437, viaje, conductor, cuenta)!;
      expect(otro.intervalo(1, inicio, dato)).toBeNull();
    }
  });
  it('un reloj incompleto, incoherente, vencido o de botón no cambia la comparación normal', () => {
    for (const cambio of [
      { instanteGps: undefined },
      { enviadaEn: undefined },
      { edadMs: undefined },
      { edadMs: -1 },
      { edadMs: 90_001 },
      { edadMs: 0 },
      { enviadaEn: t + 20_000, instanteGps: t + 20_001, edadMs: 0 },
      { leidaEn: punto.instanteGps },
    ])
      expect(
        relojParaSalto({ ...punto, ...cambio }, t + 523, 'viaje', 'conductor', sesion),
      ).toBeUndefined();
  });
  it('no guarda credenciales ni posición y solo conserva el último reloj admitido', () => {
    const fila = lecturasNuevas('viaje', null, [punto]).registroCon(
      punto,
      false,
      undefined,
      previa,
    )!;
    expect(JSON.parse(fila).relojSalto).toEqual(previa);
    for (const privado of [sesion, String(punto.lat), String(punto.lng)])
      expect(fila).not.toContain(privado);
    const otro = { ...punto, instanteGps: t + 1 };
    const avance = lecturasNuevas('viaje', fila, [otro]);
    expect(JSON.parse(avance.registroCon()!).relojSalto).toEqual(previa);
    expect(JSON.parse(avance.registroCon(otro)!)).not.toHaveProperty('relojSalto');
    expect(
      JSON.parse(lecturasNuevas('viaje', fila, []).registroCon(undefined, true)!),
    ).not.toHaveProperty('relojSalto');
  });
});

describe('C-KILOMETROS-UNICOS · marcas de un viaje', () => {
  const punto = (i: number) => ({
    lat: 1.11112345,
    lng: -2.22223456,
    enviadaEn: 1_800_000_000_000 + i * 1000,
    edadMs: 1,
  });
  it('mantiene dos lotes de marcas como máximo, sin coordenadas ni reapertura de los descartados', () => {
    let registro: string | null = null;
    for (let lote = 0; lote < 3; lote++) {
      const puntos = Array.from({ length: MAX_PUNTOS_LOTE }, (_, i) =>
        punto(lote * MAX_PUNTOS_LOTE + i),
      );
      const resultado: ReturnType<typeof lecturasNuevas<ReturnType<typeof punto>>> = lecturasNuevas(
        'uno',
        registro,
        puntos,
      );
      expect(resultado.nuevas).toHaveLength(MAX_PUNTOS_LOTE);
      registro = resultado.registroCon();
    }
    expect(registro).not.toContain(String(punto(1).lat));
    expect(registro).not.toContain(String(punto(1).lng));
    expect(registro!.length).toBeLessThan(30000);
    const ultimos = lecturasNuevas('uno', registro, [punto(0), punto(320), punto(895), punto(900)]);
    expect(ultimos.nuevas).toEqual([punto(900)]);
  });
  it('distingue lugares con la misma hora y el mismo lugar en otro instante o viaje', () => {
    const a = punto(1);
    const b = { ...a, lat: a.lat + 0.001 };
    const c = punto(2);
    const primero = lecturasNuevas('uno', null, [a, a, b, c, b]);
    expect(primero.nuevas).toEqual([a, b, c]);
    const registro = primero.registroCon(c);
    expect(lecturasNuevas('dos', registro, [a, b, c]).nuevas).toEqual([a, b, c]);
    expect(lecturasNuevas('uno', registro, [a, b, c]).nuevas).toEqual([]);
  });
  it.each([-2, -1, 1, 2])(
    'una marca GPS exacta conserva una lectura legítima a %i ms de otra',
    (delta) => {
      const x = punto(1);
      const t = x.enviadaEn - x.edadMs;
      const boton = { ...x, leidaEn: t };
      const repetida = { ...x, instanteGps: t, edadMs: x.edadMs + delta };
      const distinta = { ...x, instanteGps: t + delta };
      const registro = lecturasNuevas('uno', null, [boton]).registroCon();
      expect(lecturasNuevas('uno', registro, [repetida, distinta]).nuevas).toEqual([distinta]);
      const nativa = lecturasNuevas('uno', null, [repetida]).registroCon();
      expect(lecturasNuevas('uno', nativa, [boton, distinta]).nuevas).toEqual([distinta]);
      expect(lecturasNuevas('uno', registro, [x]).nuevas).toEqual([]);
    },
  );
  it('preserva las lecturas sin reloj de versiones anteriores', () => {
    const a = { lat: 0, lng: 0 };
    const b = { lat: 0, lng: 0.001 };
    expect(lecturasNuevas('uno', null, [a, b, a, b]).nuevas).toEqual([a, b, a, b]);
  });
});
