import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  LLAVE_ULTIMA_POSICION,
  VIGENCIA_MS,
  centroAlAbrir,
  guardarUltimaPosicion,
  leerUltimaPosicion,
  tocaGuardar,
} from './mapaAlAbrir';

/**
 * C-MAPA-AL-ABRIR (17 dic 2026) — todos los países · Driver. El mapa del inicio abre en el acto con la
 * última posición conocida; la lectura del GPS, que puede tardar mucho sin internet, solo lo corrige.
 */
const ELVIGIA = { lat: 8.6219, lng: -71.6506 };
const T0 = 1_800_000_000_000;

function almacen(inicial?: string) {
  const d = new Map<string, string>();
  if (inicial) d.set(LLAVE_ULTIMA_POSICION, inicial);
  return {
    d,
    leer: async (k: string) => d.get(k) ?? null,
    guardar: async (k: string, v: string) => void d.set(k, v),
  };
}

describe('C-MAPA-AL-ABRIR · la posición guardada', () => {
  it('lo que se guarda es lo que se lee al abrir', async () => {
    const a = almacen();
    const g = await guardarUltimaPosicion(a, ELVIGIA, null, T0);
    expect(g).toEqual({ ...ELVIGIA, en: T0 });
    expect(await leerUltimaPosicion(a, T0 + 1000)).toEqual({ ...ELVIGIA, en: T0 });
  });

  it('sin nada guardado, dañada o vieja: null (nunca una ciudad inventada)', async () => {
    expect(await leerUltimaPosicion(almacen(), T0)).toBeNull();
    expect(await leerUltimaPosicion(almacen('{no es json'), T0)).toBeNull();
    expect(await leerUltimaPosicion(almacen('{"lat":999,"lng":0,"en":1}'), T0)).toBeNull();
    const vieja = JSON.stringify({ ...ELVIGIA, en: T0 - VIGENCIA_MS - 1 });
    expect(await leerUltimaPosicion(almacen(vieja), T0)).toBeNull();
  });

  it('quieto no escribe en cada lectura: solo si se movió o pasó el minuto', () => {
    const ultima = { ...ELVIGIA, en: T0 };
    expect(tocaGuardar(ultima, ELVIGIA, T0 + 10_000)).toBe(false);
    expect(tocaGuardar(ultima, { lat: 8.6219, lng: -71.6506 }, T0 + 120_000)).toBe(false);
    // 300 m al norte: se guarda aunque no haya pasado el minuto.
    expect(tocaGuardar(ultima, { lat: 8.6246, lng: -71.6506 }, T0 + 5_000)).toBe(true);
    // 50 m y ya pasó el minuto: se guarda.
    expect(tocaGuardar(ultima, { lat: 8.62235, lng: -71.6506 }, T0 + 61_000)).toBe(true);
    expect(tocaGuardar(null, ELVIGIA, T0)).toBe(true);
  });

  it('un almacén que falla no rompe nada', async () => {
    const roto = {
      leer: async () => null,
      guardar: async () => {
        throw new Error('lleno');
      },
    };
    expect(await guardarUltimaPosicion(roto, ELVIGIA, null, T0)).toBeNull();
  });
});

describe('C-MAPA-AL-ABRIR · dónde abre el mapa', () => {
  const otra = { lat: 8.7, lng: -71.7 };
  it('la lectura de verdad manda; luego la del sistema; luego la guardada', () => {
    expect(centroAlAbrir({ aqui: ELVIGIA, sistema: otra, guardada: otra })).toEqual(ELVIGIA);
    expect(centroAlAbrir({ aqui: null, sistema: ELVIGIA, guardada: otra })).toEqual(ELVIGIA);
    expect(centroAlAbrir({ aqui: null, sistema: null, guardada: ELVIGIA })).toEqual(ELVIGIA);
    expect(centroAlAbrir({ aqui: null, sistema: null, guardada: null })).toBeNull();
  });
});

describe('C-MAPA-AL-ABRIR · el inicio de Driver lo usa solo para dibujar', () => {
  const inicio = readFileSync(join(import.meta.dirname, 'Inicio.tsx'), 'utf8');
  const mapa = readFileSync(join(import.meta.dirname, 'piezas', 'Mapa.tsx'), 'utf8');

  it('el mapa del inicio recibe un centro de apertura y lee la última posición al montar', () => {
    expect(inicio).toContain('centroAlAbrir(');
    expect(inicio).toContain('leerUltimaPosicion(almacenTelefono)');
    expect(inicio).toContain('guardarUltimaPosicion(');
    expect(inicio).toContain('getLastKnownPositionAsync');
    expect(inicio).toMatch(/centroInicial=\{centroApertura\}/);
  });

  it('el punto de apertura NO se usa como ubicación real (zona, ofertas, llegada)', () => {
    // `aqui` sigue siendo solo lo que dio el GPS: el punto de apertura nunca se pasa a setAqui.
    expect(inicio).not.toMatch(/setAqui\(\s*(guardada|sistema|puntoGuardado|centroApertura)/);
  });

  it('el mapa dibuja ese centro sin poner al conductor ahí', () => {
    expect(mapa).toContain('centroInicial');
    expect(mapa.replace(/\s+/g, ' ')).toContain(
      'yo ?? restaurante ?? casa ?? marcadores[0]?.punto ?? zonasDemanda[0] ?? centroInicial ?? null',
    );
  });
});
