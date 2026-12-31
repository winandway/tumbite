import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ hechos: [] as string[] }));
vi.mock('@tumbite/prueba-transistor', () => ({
  PruebaMotor: {
    guardarSesionPropia: () => Boolean(m.hechos.push('sesión local')),
    conectar: () => void m.hechos.push('conectar'),
    desconectar: () => void m.hechos.push('desconectar'),
  },
}));

import { conMedida } from './motorPropio';

const nuestro = {
  iniciar: () => 'pedido',
  detener: () => true,
  ponerViaje: () => true,
  actualizarSesion: () => Boolean(m.hechos.push('directo')),
};
const motor = conMedida(nuestro as never);

beforeEach(() => void (m.hechos = []));

describe('prueba de Transistor · nuestro motor, medido por la misma puerta', () => {
  it('solo contra el sitio de pruebas, y siempre por la puerta local', () => {
    expect(motor.actualizarSesion('t', 'https://divoox.com')).toBe(false);
    expect(motor.actualizarSesion('t', 'https://staging.tumbite.com')).toBe(true);
    expect(m.hechos).toEqual(['sesión local']);
  });

  it('la medida se cierra al desconectar: Driver apaga este motor con el modo, sin llamar a detener', () => {
    motor.iniciar('conectar');
    motor.ponerViaje('viaje-1', 'activo');
    motor.ponerViaje(null, 'apagado');
    expect(m.hechos).toEqual(['conectar', 'desconectar']);
  });
});
