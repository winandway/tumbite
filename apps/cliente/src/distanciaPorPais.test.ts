import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { textoDistanciaLugar } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { TEXTOS_MOTO } from './viajes/textos';

const RAIZ = import.meta.dirname;

/**
 * C-DISTANCIA-POR-PAIS (26 dic 2026) — la app del cliente. La cotización al pedir, la recogida movida, la
 * cancelación con cargo y los resultados de «¿A dónde vas?» elegían millas o kilómetros por el IDIOMA (o
 * solo sabían kilómetros). La unidad la decide el país, y siempre por la pieza única.
 */
const archivos: string[] = [];
const andar = (dir: string) => {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) andar(ruta);
    else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) archivos.push(ruta);
  }
};
andar(RAIZ);

/** Las formas en que se armaba una distancia a mano. */
const A_MANO: [string, RegExp][] = [
  ['convierte a millas o pies por su cuenta', /1609|0\.62137|3\.2808/],
  ['pega la unidad a un número', /\$\{[^`]*\} ?(km|mi|ft|m|millas|miles|metros|meters)\b(?!:)/],
  ['usa una pieza que no conoce el país', /\bdistanciaLegible\b/],
  ['da la distancia sin el país', /textoDistancia\w*\([^,]+,[^,()]+\)/],
];
/** El recibo de «Mis viajes» lo pasa a la pieza por país `fase-recibo-millas-26dic`. */
const DEL_RECIBO = /^\s*km: \(m: number\) =>/;

const fallas = (codigo: string) =>
  codigo
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l) && !DEL_RECIBO.test(l))
    .flatMap((l) => A_MANO.filter(([, r]) => r.test(l)).map(([que]) => `${que}: ${l.trim()}`));

describe('C-DISTANCIA-POR-PAIS en la app del cliente', () => {
  it('ningún texto arma una distancia sin pasar por la pieza por país', () => {
    const malas = archivos.flatMap((a) =>
      fallas(readFileSync(a, 'utf8')).map((f) => `${a.replace(RAIZ, '')} · ${f}`),
    );
    expect(malas).toEqual([]);
  });

  it('el barrido reconoce las formas viejas (si no, no cuida nada)', () => {
    for (const vieja of [
      "i === 'en' ? `${((m / 1000) * 0.621371).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`;",
      '`${(viaje.recogidaReal.distanciaM / 1000).toLocaleString(x)} km`,',
      '`porque tu conductor ya recorrió ${km.toFixed(1)} km para buscarte.`,',
      '{distanciaLegible(',
      'textoDistanciaLugar(s.distanciaM, idioma)',
    ])
      expect(fallas(vieja), vieja).not.toEqual([]);
    expect(fallas('textoDistancia(pregunta.distanciaM, idioma, viaje.pais)')).toEqual([]);
  });

  it('la cancelación con cargo recibe la distancia ya escrita', () => {
    expect(TEXTOS_MOTO.es.cancelarCargoKm('$1.00', '0.9 mi')).toContain('recorrió 0.9 mi para');
    expect(TEXTOS_MOTO.en.cancelarCargoKm('$1.00', '1.5 km')).toContain('drove 1.5 km to');
  });

  it('los resultados de «¿A dónde vas?», por el país donde está la persona', () => {
    expect(textoDistanciaLugar(600, 'es', 'VE')).toBe('0,6 km');
    expect(textoDistanciaLugar(600, 'en', 'VE')).toBe('0.6 km');
    expect(textoDistanciaLugar(1609, 'es', 'US')).toBe('1.0 mi');
    expect(textoDistanciaLugar(22_000, 'en', 'US')).toBe('14 mi');
  });
});
