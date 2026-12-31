import { describe, expect, it } from 'vitest';
import { configTransistor } from './configTransistor';

const base = {
  puerto: 47620,
  cabecera: 'x-prueba-secreto',
  secreto: 'secreto-local',
  viajeId: null,
  titulo: 'PRUEBAS',
  texto: 'Estás en línea',
};

describe('prueba de Transistor · configuración del SDK', () => {
  const c = configTransistor(base);

  it('publica solo en este mismo teléfono: nunca en otra dirección, ni en la del fabricante', () => {
    expect(c.http?.url).toBe('http://127.0.0.1:47620/transistor');
    expect(JSON.stringify(c)).not.toMatch(/https:|transistorsoft|divoox\.com/);
    expect(c.transistorAuthorizationToken).toBeUndefined();
  });

  it('no lleva el token de la sesión: el SDK guarda y registra su configuración', () => {
    expect(c.http?.headers).toEqual({ 'x-prueba-secreto': 'secreto-local' });
    expect(c.authorization).toBeUndefined();
    expect(JSON.stringify(c)).not.toMatch(/bearer|authorization"/i);
  });

  it('sigue con la app cerrada, arranca al encender y no se apaga por estar quieto', () => {
    expect(c.app).toMatchObject({
      stopOnTerminate: false,
      startOnBoot: true,
      enableHeadless: true,
    });
    expect(c.activity?.disableStopDetection).toBe(true);
    expect(c.geolocation).toMatchObject({ distanceFilter: 0, allowIdenticalLocations: true });
  });

  it('no usa el reconocimiento de actividad física (sería un permiso nuevo en la tienda)', () => {
    expect(c.activity?.disableMotionActivityUpdates).toBe(true);
  });

  it('guarda lo que no salió y cada punto lleva su viaje', () => {
    expect(c.http).toMatchObject({ autoSync: true, batchSync: true });
    expect(c.persistence?.maxRecordsToPersist).toBeGreaterThan(2_000);
    expect(c.persistence?.extras).toEqual({});
    expect(configTransistor({ ...base, viajeId: 'v1' }).persistence?.extras).toEqual({
      viajeId: 'v1',
    });
  });
});
