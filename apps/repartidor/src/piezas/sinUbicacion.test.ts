import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LATIDO_UBICACION_MS } from '@tumbite/compartido';
import {
  GRACIA_AL_VOLVER_MS,
  LLAVE_ULTIMO_EXITO,
  SIN_UBICACION_MS,
  TEXTOS_SIN_UBICACION,
  abreAjustes,
  arreglarUbicacion,
  sinUbicacion,
  textoSinUbicacion,
} from './sinUbicacionLogica';

/**
 * C-CONECTADO-DE-VERDAD (28 dic 2026) — todos los países · Driver. Con la hoja recogida, Driver decía
 * «Conectado» aunque el servidor no recibiera su ubicación, y sin nada que tocar.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');
const AHORA = Date.UTC(2026, 11, 28, 15);
const caso = (o: Partial<Parameters<typeof sinUbicacion>[0]>) =>
  sinUbicacion({
    ahora: AHORA,
    ultimoExitoEn: AHORA - 1000,
    esperandoDesde: AHORA - 3_600_000,
    delanteDesde: AHORA - 3_600_000,
    ...o,
  });

describe('C-CONECTADO-DE-VERDAD · cuándo se dice', () => {
  it('un hueco normal (el latido de dos minutos y lo que tarda el GPS) no dice nada', () => {
    expect(caso({ ultimoExitoEn: AHORA - LATIDO_UBICACION_MS })).toBe(false);
    expect(caso({ ultimoExitoEn: AHORA - LATIDO_UBICACION_MS - 45_000 })).toBe(false);
  });
  it('a los tres minutos sin un envío aceptado, sí', () => {
    expect(caso({ ultimoExitoEn: AHORA - SIN_UBICACION_MS })).toBe(true);
  });
  it('recién conectado y sin ningún envío todavía, espera; si nunca llega ninguno, lo dice', () => {
    expect(caso({ ultimoExitoEn: null, esperandoDesde: AHORA - 60_000 })).toBe(false);
    expect(caso({ ultimoExitoEn: null, esperandoDesde: AHORA - SIN_UBICACION_MS })).toBe(true);
  });
  it('un envío de antes de esta espera no la da por perdida: cuenta desde la más reciente', () => {
    // Acaba de terminar un viaje (o de conectarse) y su último envío es de hace rato.
    const viejo = { ultimoExitoEn: AHORA - 600_000 };
    expect(caso({ ...viejo, esperandoDesde: AHORA - 40_000 })).toBe(false);
    expect(caso({ ...viejo, esperandoDesde: AHORA - SIN_UBICACION_MS })).toBe(true);
  });
  it('al volver a la app se le da un rato para mandar sola, sin parpadear', () => {
    const viejo = { ultimoExitoEn: AHORA - 1_800_000 };
    expect(caso({ ...viejo, delanteDesde: AHORA - 5_000 })).toBe(false);
    expect(caso({ ...viejo, delanteDesde: AHORA - GRACIA_AL_VOLVER_MS })).toBe(true);
    // Si ya se lo estaba diciendo, salir y volver no lo borra.
    expect(caso({ ...viejo, delanteDesde: AHORA - 5_000, yaAvisado: true })).toBe(true);
    expect(caso({ ultimoExitoEn: AHORA, yaAvisado: true })).toBe(false);
  });
  it('una hora del futuro (cambió el reloj del teléfono) no cuenta como envío', () => {
    expect(caso({ ultimoExitoEn: AHORA + 3_600_000 })).toBe(true);
  });
});

describe('C-CONECTADO-DE-VERDAD · el botón', () => {
  afterEach(() => vi.restoreAllMocks());
  const correr = (o: Partial<Parameters<typeof arreglarUbicacion>[0]> = {}) =>
    arreglarUbicacion({
      permiso: async () => true,
      gps: async () => true,
      rearmar: async () => undefined,
      mandar: async () => 'mandada',
      llego: async () => true,
      sinRed: () => false,
      ...o,
    });
  it('solo queda arreglado si el servidor la aceptó', async () => {
    expect(await correr()).toBeNull();
    expect(await correr({ llego: async () => false })).toBe('reiniciar');
  });
  it('si no pudo, dice un solo paso: el de la causa', async () => {
    const mandar = vi.fn(async () => 'mandada' as const);
    expect(await correr({ permiso: async () => false, gps: async () => false, mandar })).toBe(
      'permiso',
    );
    expect(await correr({ gps: async () => false, mandar })).toBe('gps');
    expect(mandar).not.toHaveBeenCalled();
    expect(await correr({ mandar: async () => 'sin_lectura' })).toBe('cielo');
    expect(await correr({ mandar: async () => 'sin_red' })).toBe('internet');
    expect(await correr({ llego: async () => false, sinRed: () => true })).toBe('internet');
  });
  it('que el servicio no arranque no frena el envío de ahora', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await correr({ rearmar: () => Promise.reject(new Error('no')) })).toBeNull();
    expect(await correr({ rearmar: () => new Promise(() => undefined) })).toBeNull();
  });
  it('un texto y un botón por paso, en los dos idiomas', () => {
    const pasos = Object.keys(TEXTOS_SIN_UBICACION.es.pasos) as Parameters<
      typeof textoSinUbicacion
    >[1][];
    expect(Object.keys(TEXTOS_SIN_UBICACION.en.pasos)).toEqual(pasos);
    for (const i of ['es', 'en'])
      for (const p of [null, ...pasos]) {
        const { texto, boton } = textoSinUbicacion(i, p);
        expect(texto.length, `${i} ${p}`).toBeLessThan(100);
        expect(boton).toBeTruthy();
      }
    expect(pasos.filter((p) => abreAjustes(p))).toEqual(['permiso', 'gps']);
  });
});

describe('C-CONECTADO-DE-VERDAD · en el inicio', () => {
  const inicio = leer('Inicio.tsx');
  it('usa la misma hora que anota el envío aceptado', () => {
    expect(leer('ubicacionFondo.ts')).toContain(
      `const LLAVE_ULTIMO_EXITO = '${LLAVE_ULTIMO_EXITO}';`,
    );
  });
  it('la franja va en la hoja recogida y en la abierta, una sola, y el título deja de decir «Conectado»', () => {
    const recogida = inicio.slice(inicio.indexOf('arriba={\n        hojaRecogida ? ('));
    expect(recogida.slice(0, recogida.indexOf(') : ('))).toContain('{franjaSinUbicacion}');
    expect(inicio).toContain('{franjaSinUbicacion ?? avisoServicio}');
    expect(inicio.match(/\{franjaSinUbicacion/g)).toHaveLength(2);
    expect(inicio).toMatch(/: ubicacionPerdida\.sin\s+\? idioma === 'en'/);
  });
});
