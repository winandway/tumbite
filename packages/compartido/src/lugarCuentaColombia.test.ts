import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PAISES_CON_CATALOGO, estadosDelPais, leerLugarCuenta } from './lugarCuenta';
import {
  CLAVE_COLOMBIA_ENCENDIDA,
  DEPARTAMENTOS_CO,
  colombiaEncendida,
  departamentosDeColombia,
  leerLugarColombia,
  lugarColombiaEscrito,
} from './lugarCuentaColombia';

/**
 * C-COLOMBIA-APAGADA-HASTA-LA-ORDEN (24 dic 2026) — Colombia. El selector de Colombia existe y está
 * apagado: el registro público sigue igual (Venezuela y Estados Unidos) hasta la orden de Richard.
 */
const santaMarta = { pais: 'CO', departamento: '47', ciudad: 'Santa Marta', divipola: '47001' };

describe('C-COLOMBIA-APAGADA-HASTA-LA-ORDEN', () => {
  it('apagada: no hay departamentos, no se lee ningún lugar y el registro público no conoce Colombia', () => {
    expect(departamentosDeColombia(false)).toEqual([]);
    expect(leerLugarColombia(santaMarta, false)).toBeNull();
    expect(PAISES_CON_CATALOGO).toEqual(['VE', 'US']);
    expect(estadosDelPais('CO')).toEqual([]);
    expect(
      leerLugarCuenta({
        ...santaMarta,
        estado: '47',
        lugarId: 'gn:3668614',
        lat: 11.2,
        lng: -74.2,
      }),
    ).toBeNull();
  });

  it('solo el valor exacto «si» de la configuración la enciende', () => {
    expect(CLAVE_COLOMBIA_ENCENDIDA).toBe('colombia_piloto_encendido');
    for (const v of [null, undefined, '', 'no', '1', 'true', 'SI', ' si'])
      expect(colombiaEncendida(v)).toBe(false);
    expect(colombiaEncendida('si')).toBe(true);
  });

  it('los 33 territorios son los mismos del catálogo de la base de Colombia', () => {
    const sql = readFileSync(
      fileURLToPath(new URL('../../../scripts/zonas/santa-marta/catalogo.sql', import.meta.url)),
      'utf8',
    );
    const delCatalogo = [...sql.matchAll(/\('(\d\d)','([^']+)','(?:departamento|distrito)',/g)].map(
      (m) => ({ codigo: m[1], nombre: m[2] }),
    );
    expect(delCatalogo).toHaveLength(33);
    expect(DEPARTAMENTOS_CO).toEqual(delCatalogo);
    expect(new Set(DEPARTAMENTOS_CO.map((d) => d.codigo)).size).toBe(33);
  });

  it('encendida: Magdalena → Santa Marta entra al piloto con pesos, hora de Bogotá y prefijo 57', () => {
    expect(leerLugarColombia(santaMarta, true)).toEqual({
      pais: 'CO',
      departamento: '47',
      ciudad: 'Santa Marta',
      divipola: '47001',
      moneda: 'COP',
      zonaHoraria: 'America/Bogota',
      prefijo: '57',
      zonaId: 'CO-MAG-SANTA-MARTA',
      estado: 'piloto',
    });
    expect(lugarColombiaEscrito({ departamento: '47', ciudad: 'Santa Marta' })).toBe(
      'Santa Marta, Magdalena',
    );
  });

  it('una ciudad sin datos queda pendiente con su propio nombre, nunca en otra ciudad ni en otro país', () => {
    const cienaga = leerLugarColombia(
      { pais: 'CO', departamento: '47', ciudad: 'Ciénaga', divipola: '47189' },
      true,
    );
    expect(cienaga).toMatchObject({
      ciudad: 'Ciénaga',
      zonaId: null,
      estado: 'pendiente',
      moneda: 'COP',
    });
  });

  it('rechaza otro país, un departamento que no existe, un código de otro departamento y un nombre ajeno al código', () => {
    for (const malo of [
      { ...santaMarta, pais: 'VE' },
      { ...santaMarta, departamento: '00' },
      { ...santaMarta, departamento: '08' },
      { ...santaMarta, divipola: '4700' },
      { ...santaMarta, ciudad: 'Valencia' },
      { ...santaMarta, ciudad: '' },
      null,
    ])
      expect(leerLugarColombia(malo, true), JSON.stringify(malo)).toBeNull();
  });
});
