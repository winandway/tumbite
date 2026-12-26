import { describe, expect, it } from 'vitest';
import { ESTADOS_US } from './lugarCuenta';
import { horaDeCiudadNueva, mismaHoraTodoElAno, zonaHorariaReal } from './horaPorEstado';

const hora = (region: string, lat?: number, lng?: number) =>
  horaDeCiudadNueva({ id: `US-${region}-EJEMPLO`, pais: 'US', region, lat, lng });

describe('C-ZONA-HORA-ESTADO: con qué hora nace una ciudad', () => {
  it('Huntsville, Alabama, va con hora central, también con el código corto de una que se abrió sola', () => {
    const z = { id: 'US-HUNTSVILLE', pais: 'US', lat: 34.73, lng: -86.59 };
    expect(horaDeCiudadNueva({ ...z, region: 'AL' })).toEqual({
      zonaHoraria: 'America/Chicago',
      confirmar: false,
    });
    expect(horaDeCiudadNueva({ ...z, region: 'Alabama' }).zonaHoraria).toBe('America/Chicago');
    // Sin estado: la franja aproximada de su punto, y se pide confirmar.
    expect(horaDeCiudadNueva(z)).toEqual({ zonaHoraria: 'America/Chicago', confirmar: true });
  });

  it('los 50 estados y el Distrito de Columbia tienen su hora, y todas existen', () => {
    for (const { codigo } of ESTADOS_US) {
      const h = hora(codigo).zonaHoraria;
      expect(zonaHorariaReal(h), codigo).toBe(h);
    }
  });

  it('los estados de dos horas: manda el punto de la ciudad, y siempre se pide confirmar', () => {
    const casos: [string, number, number, string][] = [
      ['FL', 25.76, -80.19, 'America/New_York'], // Miami
      ['FL', 30.42, -87.22, 'America/Chicago'], // Pensacola
      ['FL', 30.44, -84.28, 'America/New_York'], // Tallahassee
      ['TX', 29.76, -95.37, 'America/Chicago'], // Houston
      ['TX', 31.76, -106.49, 'America/Denver'], // El Paso
      ['TN', 36.16, -86.78, 'America/Chicago'], // Nashville
      ['TN', 35.96, -83.92, 'America/New_York'], // Knoxville
      ['TN', 35.05, -85.31, 'America/New_York'], // Chattanooga
      ['KY', 38.25, -85.76, 'America/New_York'], // Louisville
      ['KY', 36.99, -86.44, 'America/Chicago'], // Bowling Green
      ['IN', 39.77, -86.16, 'America/Indiana/Indianapolis'], // Indianapolis
      ['IN', 41.59, -87.35, 'America/Chicago'], // Gary
      ['IN', 37.97, -87.57, 'America/Chicago'], // Evansville
      ['IN', 41.68, -86.25, 'America/Indiana/Indianapolis'], // South Bend
      ['IN', 38.68, -87.53, 'America/Indiana/Indianapolis'], // Vincennes
      ['MI', 42.48, -83.47, 'America/Detroit'], // Novi
      ['MI', 46.54, -87.4, 'America/Detroit'], // Marquette
      ['MI', 45.82, -88.07, 'America/Chicago'], // Iron Mountain
      ['ND', 46.88, -96.79, 'America/Chicago'], // Fargo
      ['ND', 46.88, -102.79, 'America/Denver'], // Dickinson
      ['SD', 43.54, -96.73, 'America/Chicago'], // Sioux Falls
      ['SD', 44.08, -103.23, 'America/Denver'], // Rapid City
      ['NE', 41.26, -95.94, 'America/Chicago'], // Omaha
      ['NE', 41.87, -103.67, 'America/Denver'], // Scottsbluff
      ['KS', 37.69, -97.34, 'America/Chicago'], // Wichita
      ['KS', 39.35, -101.71, 'America/Denver'], // Goodland
      ['ID', 43.62, -116.2, 'America/Boise'], // Boise
      ['ID', 47.68, -116.78, 'America/Los_Angeles'], // Coeur d’Alene
      ['OR', 45.52, -122.68, 'America/Los_Angeles'], // Portland
      ['OR', 44.03, -116.96, 'America/Boise'], // Ontario
    ];
    for (const [estado, lat, lng, zonaHoraria] of casos)
      expect(hora(estado, lat, lng), `${estado} ${lat} ${lng}`).toEqual({
        zonaHoraria,
        confirmar: true,
      });
    // Sin punto, la de la mayor parte del estado.
    expect(hora('TX')).toEqual({ zonaHoraria: 'America/Chicago', confirmar: true });
  });

  it('fuera de Estados Unidos sigue la hora de su país', () => {
    expect(horaDeCiudadNueva({ id: 'VE-MER-ELVIGIA', pais: 'VE', region: 'L' })).toEqual({
      zonaHoraria: 'America/Caracas',
      confirmar: false,
    });
    expect(horaDeCiudadNueva({ id: 'PE-ICA-ICA', pais: 'pe' }).zonaHoraria).toBe('America/Lima');
  });

  it('solo vale una zona horaria real, y se escribe como es', () => {
    expect(zonaHorariaReal('America/Chicago')).toBe('America/Chicago');
    expect(zonaHorariaReal(' america/chicago ')).toBe('America/Chicago');
    for (const mala of ['', 'America/Huntsville', 'Central', 'CST', '-06:00', 'GMT-6'])
      expect(zonaHorariaReal(mala), mala).toBeNull();
  });

  it('dos nombres de la misma hora no cuentan como distintos', () => {
    expect(mismaHoraTodoElAno('America/New_York', 'America/Detroit')).toBe(true);
    expect(mismaHoraTodoElAno('America/New_York', 'America/Chicago')).toBe(false);
    expect(mismaHoraTodoElAno('America/Denver', 'America/Phoenix')).toBe(false);
  });
});
