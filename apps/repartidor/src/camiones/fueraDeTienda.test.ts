// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '@tumbite/compartido';

/** C-CAMIONES-FUERA-DE-TIENDA (28 dic 2026) — todos los países, Driver de Android. */
const { paquete, sistema } = vi.hoisted(() => ({
  paquete: { expoConfig: { extra: {} as Record<string, unknown> } },
  sistema: { OS: 'android' },
}));
vi.mock('expo-constants', () => ({ default: paquete }));
vi.mock('react-native', () => ({ Platform: sistema }));
import { CAPACIDADES_AVISOS } from '@tumbite/compartido';
import { camionesEnEstaCompilacion, capacidadesDeCamiones } from './enEstaCompilacion';
import { useEntradaCamiones } from './useEntradaCamiones';

const pedir = vi.fn(async (_m: string, ruta: string) =>
  ruta.endsWith('/ficha')
    ? { abierto: true, camiones: [{ estado: 'aprobado', visible: true }] }
    : { abierto: true, camion: { id: 'v1' }, cargas: [], perdidas: [] },
);
const api = { pedir } as unknown as Api;
const entrada = async () => {
  const h = renderHook(({ vista }) => useEntradaCamiones(api, vista), {
    initialProps: { vista: 'inicio' },
  });
  await act(async () => undefined);
  h.rerender({ vista: 'cuenta' });
  await act(async () => undefined);
  return h.result.current;
};

beforeEach(() => {
  pedir.mockClear();
  paquete.expoConfig.extra = {};
  sistema.OS = 'android';
});
afterEach(cleanup);

describe('C-CAMIONES-FUERA-DE-TIENDA · el paquete de tienda sin Camiones', () => {
  it('apagado: con un camión aprobado no hay entrada y no se pregunta nada', async () => {
    paquete.expoConfig.extra = { camiones: false };
    expect(await entrada()).toBeNull();
    expect(pedir).not.toHaveBeenCalled();
  });
  it('de fábrica: la entrada sale como siempre', async () => {
    expect(await entrada()).not.toBeNull();
    expect(pedir).toHaveBeenCalledWith('GET', '/datos/conductor/camiones/ficha');
  });
  it('solo lo apaga el paquete de Android que lo dice: web y iPhone siguen iguales', () => {
    expect(camionesEnEstaCompilacion('android', { camiones: false })).toBe(false);
    for (const extra of [{}, null, undefined, { camiones: true }])
      expect(camionesEnEstaCompilacion('android', extra)).toBe(true);
    for (const otra of ['web', 'ios'])
      expect(camionesEnEstaCompilacion(otra, { camiones: false })).toBe(true);
  });
});

describe('C-CAMIONES-FUERA-DE-TIENDA · el teléfono dice si trae Camiones', () => {
  it('lo declara solo el paquete que lo trae, y el servidor lo entiende', () => {
    expect(capacidadesDeCamiones()).toEqual(['camiones']);
    expect(CAPACIDADES_AVISOS).toContain('camiones');
    paquete.expoConfig.extra = { camiones: false };
    expect(capacidadesDeCamiones()).toEqual([]);
  });
  it('viaja con el registro del teléfono', () => {
    const f = readFileSync(join(import.meta.dirname, '..', 'ofertaBloqueo.ts'), 'utf8');
    expect(f).toMatch(
      /registrarCapacidadesExtra\(\(\) => \[[\s\S]{0,120}\.\.\.capacidadesDeCamiones\(\),\s*\]\);/,
    );
  });
});

describe('C-CAMIONES-FUERA-DE-TIENDA · Inicio no deja ninguna puerta abierta', () => {
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('la vista, la hoja, el enlace y el aviso pasan por el interruptor', () => {
    expect(inicio).toMatch(/const CON_CAMIONES = camionesEnEstaCompilacion\(\);/);
    expect(inicio).toMatch(/if \(CON_CAMIONES && vista === 'camiones'\)\s+return lienzo\(/);
    expect(inicio).toMatch(/\{CON_CAMIONES \? \(\s+<HojaCargas/);
    expect(inicio).toMatch(/const deCarga = CON_CAMIONES && cargaDeEnlace\(enlaceEntrante\);/);
    expect(inicio).toMatch(/const camiones = CON_CAMIONES && destinoDelAviso\(d\);/);
    // Una puerta nueva a la sección tiene que pasar también por el interruptor y sumarse aquí.
    expect(inicio.match(/setVista\('camiones'\)/g)).toHaveLength(3);
    expect(inicio.match(/<(?:Camiones|HojaCargas)\b/g)).toHaveLength(2);
    // Las dos filas salen solo con la entrada, que apagado es siempre `null`.
    expect(inicio.match(/<FilaCamiones\b/g)).toHaveLength(2);
    expect(inicio.match(/entradaCamiones (?:\? \(|&& !estado\?\.activo \? \()/g)).toHaveLength(2);
    expect(inicio).toMatch(/conCamion: entradaCamiones !== null/);
  });
  it('registrar un camión como vehículo no depende del interruptor', () => {
    expect(inicio).toMatch(
      /\n {4}if \(pantallaDeEnlaceDriver\(enlaceEntrante\) === 'agregarCarga'\)/,
    );
    expect(inicio).toMatch(/\n {2}if \(vista === 'agregarCarga'\)/);
  });
});
