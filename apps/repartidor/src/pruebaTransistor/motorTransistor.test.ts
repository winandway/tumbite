import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  ordenes: [] as string[],
  extras: null as unknown,
  conSesion: true,
  vivo: true,
  ultimoEnvioEn: null as number | null,
  tarea: null as null | ((e: { name: string }) => Promise<void>),
  encendido: false,
}));

vi.mock('react-native-background-geolocation', () => ({
  default: {
    registerHeadlessTask: (f: (e: { name: string }) => Promise<void>) => (m.tarea = f),
    onHeartbeat: () => ({ remove: () => undefined }),
    ready: async (c: { persistence: { extras: unknown } }) => {
      m.ordenes.push('ready');
      m.extras = c.persistence.extras;
    },
    setConfig: async (c: { persistence: { extras: unknown } }) => {
      m.ordenes.push('setConfig');
      m.extras = c.persistence.extras;
    },
    getState: async () => ({ enabled: m.encendido }),
    start: async () => {
      m.ordenes.push('start');
      m.encendido = true;
    },
    changePace: async (si: boolean) => void m.ordenes.push(`pace ${si}`),
    stop: async () => {
      m.ordenes.push('stop');
      m.encendido = false;
    },
    destroyLocations: async () => void m.ordenes.push('destroy'),
    getCurrentPosition: async () => void m.ordenes.push('lectura'),
  },
}));
vi.mock('@tumbite/prueba-transistor', () => ({
  PruebaMotor: {
    puerta: () => ({ puerto: 47620, cabecera: 'x', secreto: 's' }),
    guardarSesion: () => true,
    ponerViaje: () => true,
    borrarSesion: () => (m.conSesion = false),
    conectar: () => undefined,
    desconectar: () => undefined,
    anotar: (q: string) => m.ordenes.push(q),
    estado: () => ({
      vivo: m.vivo,
      conSesion: m.conSesion,
      paradoPor: null,
      ultimoEnvioEn: m.ultimoEnvioEn,
      ultimaRespuesta: null,
    }),
  },
}));

import { crearMotorTransistor } from './motorTransistor';

const asentar = () => new Promise((r) => setTimeout(r, 0));
const nuevo = () => {
  const motor = crearMotorTransistor({} as never);
  if (!motor) throw new Error('sin motor');
  return motor;
};

beforeEach(() => {
  Object.assign(m, { ordenes: [], extras: null, conSesion: true, ultimoEnvioEn: null, vivo: true });
  m.encendido = false;
});

describe('prueba de Transistor · el SDK con la cara de nuestro motor', () => {
  it('sin sesión no arranca nada', async () => {
    m.conSesion = false;
    expect(nuevo().iniciar('conectar')).toBe('sin_sesion');
    await asentar();
    expect(m.ordenes).toEqual([]);
  });

  it('arranca en orden y queda «en movimiento»', async () => {
    expect(nuevo().iniciar('conectar')).toBe('pedido');
    await asentar();
    expect(m.ordenes).toEqual(['ready', 'start', 'pace true']);
  });

  it('conectarse y desconectarse enseguida nunca deja el SDK encendido', async () => {
    const motor = nuevo();
    motor.iniciar('conectar');
    motor.detener('desconectado');
    await asentar();
    expect(m.encendido).toBe(false);
    expect(m.ordenes).not.toContain('start');
  });

  it('el viaje va pegado a cada punto y se quita al terminarlo', async () => {
    const motor = nuevo();
    motor.iniciar('conectar');
    motor.ponerViaje('viaje-1', 'activo');
    await asentar();
    expect(m.extras).toEqual({ viajeId: 'viaje-1' });
    motor.ponerViaje(null, 'libre');
    await asentar();
    expect(m.extras).toEqual({});
  });

  it('el pulso sin pantalla pide lectura solo si lleva rato callado, y nunca sin sesión', async () => {
    nuevo();
    m.ultimoEnvioEn = Date.now() - 10_000;
    await m.tarea?.({ name: 'heartbeat' });
    expect(m.ordenes).toEqual([]);
    m.ultimoEnvioEn = null;
    await m.tarea?.({ name: 'heartbeat' });
    expect(m.ordenes).toEqual(['lectura']);
    m.conSesion = false;
    await m.tarea?.({ name: 'heartbeat' });
    expect(m.ordenes).toEqual(['lectura']);
  });
});
