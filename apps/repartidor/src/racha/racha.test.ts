import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_RACHA, TEXTOS_RANGOS, centavosConDecimal, horasYMinutos } from './textos';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026) — Driver, todos los países donde la ciudad la
 * encienda (de fábrica, Venezuela). La racha se gana en centavos de descuento en la comisión: nunca
 * habla de «puntos» (los puntos son los del rango y no se mezclan) ni de efectivo o retiros.
 */
const fuente = (archivo: string) => readFileSync(join(__dirname, archivo), 'utf8');

const REGLAS = {
  centavosHora: 1,
  horasDia: 4,
  minutosGracia: 25,
  rechazoMaxPct: 50,
  canjePct: 50,
  venceDias: 60,
  multiplicadores: [{ desde: 7, milesimas: 2000 }],
  bonos: [{ dias: 30, centavos: 30 }],
};

const todosLosTextos = (o: unknown, clave = ''): string[] => {
  if (typeof o === 'string') return [o];
  if (typeof o === 'function') {
    const f = o as (...a: unknown[]) => unknown;
    if (clave === 'reglas') return todosLosTextos(f(REGLAS, (m: number) => `x${m / 1000}`));
    return todosLosTextos(f(3, '1.50', 4));
  }
  if (Array.isArray(o)) return o.flatMap((v) => todosLosTextos(v));
  if (o && typeof o === 'object')
    return Object.entries(o).flatMap(([k, v]) => todosLosTextos(v, k));
  return [];
};

describe('C-RACHA-DIVOOX · textos de la racha en Driver', () => {
  it('español e inglés tienen las mismas piezas', () => {
    expect(Object.keys(TEXTOS_RACHA.en).sort()).toEqual(Object.keys(TEXTOS_RACHA.es).sort());
    expect(Object.keys(TEXTOS_RANGOS.en).sort()).toEqual(Object.keys(TEXTOS_RANGOS.es).sort());
  });
  it('la racha nunca dice «puntos» ni «Pronto», y deja claro que no es efectivo', () => {
    const es = todosLosTextos(TEXTOS_RACHA.es).join(' ').toLowerCase();
    const en = todosLosTextos(TEXTOS_RACHA.en).join(' ').toLowerCase();
    expect(es).not.toMatch(/\bpuntos?\b|pronto/);
    expect(es).toContain('no es efectivo ni se retira');
    expect(en).not.toMatch(/\bpoints?\b|coming soon/);
    expect(en).toContain('it isn’t cash, it can’t be withdrawn');
    expect(es).toContain('comisión');
    expect(en).toContain('divoox fee');
  });
  it('cifras: centavos con su decimal y horas en palabras cortas', () => {
    expect(centavosConDecimal(1500, 'es')).toBe('1,5');
    expect(centavosConDecimal(1500, 'en')).toBe('1.5');
    expect(centavosConDecimal(2000, 'es')).toBe('2');
    expect(horasYMinutos(245)).toBe('4 h 5 min');
  });
});

describe('C-RACHA-DIVOOX · dónde vive en Driver', () => {
  const inicio = fuente('../Inicio.tsx');
  it('la tarjeta de la racha va en el inicio y su historial tiene vista propia', () => {
    expect(inicio).toContain('<TarjetaRacha');
    expect(inicio).toMatch(/vista === 'racha'/);
    expect(fuente('TarjetaRacha.tsx')).toContain('testID="racha-cuenta-regresiva"');
  });
  it('la barra de rangos reemplaza la tarjeta vieja de puntos (no se duplica)', () => {
    expect(inicio.match(/testID="tus-puntos"/g) ?? []).toHaveLength(0);
    expect(fuente('BarraRangos.tsx').match(/testID="tus-puntos"/g)).toHaveLength(1);
    expect(inicio).toContain('<TarjetaRangos');
    const cuenta = fuente('../rediseno/CuentaDriver.tsx');
    expect(cuenta).toContain('testID="cuenta-rangos"');
    expect(cuenta).toContain('testID="cuenta-racha"');
  });
  it('el premio de cada rango sale del servidor, nunca de una cifra fija en la app', () => {
    const barra = fuente('BarraRangos.tsx');
    expect(barra).toContain('/datos/repartidor/rangos');
    expect(barra).not.toMatch(/premio[A-Za-z]*:\s*\d/);
  });
});

describe('C-GANANCIA-EN-VERDE · la racha y los rangos muestran lo ganado en verde', () => {
  // Regla de Richard (15 dic 2026): toda ganancia, premio, beneficio o punto ganado va en VERDE,
  // sobre una caja verde suave tipo billetera; el rojo es solo para gastos, deudas y pérdidas.
  const elemento = (codigo: string, testID: string) => {
    const i = codigo.indexOf(`testID="${testID}"`);
    expect(i, `falta ${testID}`).toBeGreaterThan(-1);
    return codigo.slice(codigo.lastIndexOf('<Text', i), i);
  };
  const tarjeta = fuente('TarjetaRacha.tsx');
  const historial = fuente('HistorialRacha.tsx');
  const rangos = fuente('BarraRangos.tsx');
  const ganancias: [string, string][] = [
    [tarjeta, 'racha-multiplicador'],
    [tarjeta, 'racha-hoy'],
    [tarjeta, 'racha-saldo-tarjeta'],
    [historial, 'racha-saldo'],
    [rangos, 'rangos-puntos'],
    [rangos, 'rango-premio'],
    [rangos, 'tus-puntos-cifra'],
    [rangos, 'tus-puntos-premio'],
  ];

  it.each(ganancias)('cada cifra ganada va en verde, nunca en rojo (%#)', (codigo, testID) => {
    const e = elemento(codigo, testID);
    expect(e).toContain('COLOR.exito');
    expect(e).not.toMatch(/COLOR\.(marca|primario|error|peligro)/);
  });

  it('el descuento de hoy y lo guardado van sobre la caja verde suave', () => {
    expect(tarjeta).toMatch(/backgroundColor: COLOR\.exitoSuave, borderRadius: 12/);
    const caja = tarjeta.slice(tarjeta.lastIndexOf('<CajaGanancia>', tarjeta.indexOf('racha-hoy')));
    expect(caja.indexOf('</CajaGanancia>')).toBeGreaterThan(caja.indexOf('racha-saldo-tarjeta'));
    expect(historial).toMatch(/<CajaGanancia>[\s\S]*racha-saldo[\s\S]*<\/CajaGanancia>/);
    expect(rangos).toMatch(/<CajaGanancia>[\s\S]*rangos-puntos[\s\S]*<\/CajaGanancia>/);
  });

  it('el multiplicador no lleva el fondo rojo suave de la marca', () => {
    const i = tarjeta.indexOf('testID="racha-multiplicador"');
    expect(tarjeta.slice(i - 400, i)).not.toContain('marcaSuave');
  });
});
