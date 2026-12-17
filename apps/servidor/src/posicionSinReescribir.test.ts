import { describe, expect, it } from 'vitest';
import { MINUTOS_UBICACION_VIGENTE } from './operaciones';
import { REFRESCO_LIBRE_S, hayQueReescribirPosicion } from './rutas/operacion';

// C-POSICION-SIN-REESCRIBIR: la ficha del repartidor no se reescribe con cada lectura del GPS.
describe('C-POSICION-SIN-REESCRIBIR', () => {
  const ahora = Date.parse('2026-11-09T12:00:00Z');
  const ficha = { lat: 42.5254, lng: -83.4662, ubicacion_en: '2026-11-09 11:59:50' };

  it('quieto y con posición reciente: no escribe', () => {
    expect(hayQueReescribirPosicion(ficha, { lat: 42.52541, lng: -83.46621 }, ahora)).toBe(false);
  });
  it('se movió 25 m o más: escribe', () => {
    expect(hayQueReescribirPosicion(ficha, { lat: 42.5258, lng: -83.4662 }, ahora)).toBe(true);
  });
  it('quieto pero la última posición tiene un minuto: escribe para seguir vivo', () => {
    const vieja = { ...ficha, ubicacion_en: '2026-11-09 11:58:59' };
    expect(hayQueReescribirPosicion(vieja, { lat: 42.5254, lng: -83.4662 }, ahora)).toBe(true);
  });
  it('sin posición previa: escribe', () => {
    expect(hayQueReescribirPosicion({}, { lat: 42.5254, lng: -83.4662 }, ahora)).toBe(true);
  });
});

// C-LATIDO-LIBRE-90S: el conductor libre y quieto late cada 90 s; con trabajo activo, cada 60 s.
describe('C-LATIDO-LIBRE-90S', () => {
  const ahora = Date.parse('2026-12-17T12:00:00Z');
  const quieto = { lat: 42.5254, lng: -83.4662 };
  const conEdad = (s: number) => ({
    ...quieto,
    ubicacion_en: new Date(ahora - s * 1000).toISOString().slice(0, 19).replace('T', ' '),
  });
  it('libre y quieto con 75 s: no escribe (antes sí, a los 60 s)', () => {
    expect(hayQueReescribirPosicion(conEdad(75), quieto, ahora, true)).toBe(false);
  });
  it('libre y quieto con 90 s: escribe para seguir vivo', () => {
    expect(hayQueReescribirPosicion(conEdad(90), quieto, ahora, true)).toBe(true);
  });
  it('con trabajo activo a los 60 s: escribe igual que siempre', () => {
    expect(hayQueReescribirPosicion(conEdad(60), quieto, ahora, false)).toBe(true);
  });
  it('libre pero movido 25 m: escribe de inmediato', () => {
    expect(
      hayQueReescribirPosicion(conEdad(10), { lat: 42.5258, lng: -83.4662 }, ahora, true),
    ).toBe(true);
  });
  it('el latido libre deja margen bajo los 2 minutos de ubicación vigente', () => {
    // La app manda cada 15 s: el latido real cae en el primer envío con 90 s o más (hasta 105 s).
    expect(REFRESCO_LIBRE_S + 15).toBeLessThan(MINUTOS_UBICACION_VIGENTE * 60);
  });
});
