import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RASTREO-NATIVO (28 dic 2026; todos los países · Driver Android). Quién usa el motor nativo lo dice
 * el servidor, y Driver se lo pregunta UNA vez al conectarse. Si la ruta no existe, falla o tarda, la
 * respuesta es «no» y sigue el motor de siempre, sin ningún aviso. Nunca cambia en viaje.
 */
const tel = vi.hoisted(() => ({
  enElPaquete: true,
  elegidos: [] as boolean[],
  rompe: false,
  /** El servicio nativo ya está corriendo (Driver se reabre con el conductor en línea). */
  vivo: false,
}));

vi.mock('react-native', () => ({ Platform: { OS: 'android', Version: 35 } }));
vi.mock('@tumbite/rastreo-nativo', () => ({
  RastreoNativo: {
    estado: () => {
      if (tel.rompe) throw new Error('módulo a medias');
      return {
        motor: tel.vivo ? 'nativo' : 'apagado',
        vivo: tel.vivo,
        enElPaquete: tel.enElPaquete,
      };
    },
    elegirMotor: (si: boolean) => {
      if (tel.rompe) throw new Error('módulo a medias');
      tel.elegidos.push(si);
      return si;
    },
  },
}));

import { acordarMotorConServidor, ESPERA_MOTOR_MS } from './motorNativo';

const pedidos: { url: string; cabeceras: Record<string, string> }[] = [];
let contesta: (senal: AbortSignal) => Promise<Response>;
const datos = { token: 'ficha-de-prueba', servidor: 'https://pruebas.invalid', enViaje: false };

beforeEach(() => {
  tel.enElPaquete = true;
  tel.elegidos = [];
  tel.rompe = false;
  tel.vivo = false;
  pedidos.length = 0;
  contesta = async () => new Response(JSON.stringify({ nativo: true }), { status: 200 });
  vi.stubGlobal('fetch', (url: string, o: RequestInit) => {
    pedidos.push({ url, cabeceras: o.headers as Record<string, string> });
    return contesta(o.signal as AbortSignal);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('C-RASTREO-NATIVO · Driver acuerda el motor con el servidor', () => {
  it('pregunta una vez, con su sesión, y elige lo que dijo el servidor', async () => {
    await acordarMotorConServidor(datos);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.url).toBe('https://pruebas.invalid/datos/repartidor/motor-rastreo');
    expect(pedidos[0]!.cabeceras.Authorization).toBe('Bearer ficha-de-prueba');
    expect(tel.elegidos).toEqual([true]);
  });

  it('el servidor dice que no: queda en «no»', async () => {
    contesta = async () => new Response(JSON.stringify({ nativo: false }), { status: 200 });
    await acordarMotorConServidor(datos);
    expect(tel.elegidos).toEqual([false]);
  });

  it.each([
    ['la ruta no existe (404)', async () => new Response('no', { status: 404 })],
    ['el servidor falla (500)', async () => new Response('{}', { status: 500 })],
    ['contesta algo que no es JSON', async () => new Response('<html>', { status: 200 })],
    [
      'contesta otra forma',
      async () => new Response(JSON.stringify({ nativo: 'si' }), { status: 200 }),
    ],
    [
      'no hay red',
      async () => {
        throw new TypeError('Network request failed');
      },
    ],
  ])('%s: queda en «no», sin lanzar', async (_, respuesta) => {
    contesta = respuesta as typeof contesta;
    await expect(acordarMotorConServidor(datos)).resolves.toBeUndefined();
    expect(tel.elegidos).toEqual([false]);
  });

  it('tarda: a los pocos segundos se corta la espera y queda en «no»', async () => {
    vi.useFakeTimers();
    contesta = (senal) =>
      new Promise((_, rechazar) => {
        senal.addEventListener('abort', () => rechazar(new Error('cortado')));
      });
    const espera = acordarMotorConServidor(datos);
    await vi.advanceTimersByTimeAsync(ESPERA_MOTOR_MS + 10);
    await espera;
    expect(ESPERA_MOTOR_MS).toBeLessThanOrEqual(4_000);
    expect(tel.elegidos).toEqual([false]);
  });

  it.each([
    ['la ruta no existe (404)', async () => new Response('no', { status: 404 })],
    ['el servidor falla (500)', async () => new Response('{}', { status: 500 })],
    ['contesta algo que no es JSON', async () => new Response('<html>', { status: 200 })],
    [
      'no hay red',
      async () => {
        throw new TypeError('Network request failed');
      },
    ],
  ])(
    'con el nativo YA corriendo, %s: no se toca (no se apaga un motor que anda por una respuesta que no dice nada)',
    async (_, respuesta) => {
      tel.vivo = true;
      contesta = respuesta as typeof contesta;
      await expect(acordarMotorConServidor(datos)).resolves.toBeUndefined();
      expect(tel.elegidos).toEqual([]);
    },
  );

  it('con el nativo ya corriendo, un «no» CLARO del servidor sí lo cambia, y un «sí» lo deja como está', async () => {
    tel.vivo = true;
    contesta = async () => new Response(JSON.stringify({ nativo: false }), { status: 200 });
    await acordarMotorConServidor(datos);
    expect(tel.elegidos).toEqual([false]);
    contesta = async () => new Response(JSON.stringify({ nativo: true }), { status: 200 });
    await acordarMotorConServidor(datos);
    expect(tel.elegidos).toEqual([false, true]);
  });

  it('en viaje no pregunta ni cambia nada', async () => {
    await acordarMotorConServidor({ ...datos, enViaje: true });
    expect(pedidos).toHaveLength(0);
    expect(tel.elegidos).toEqual([]);
  });

  it('sin el motor en el paquete no gasta una petición', async () => {
    tel.enElPaquete = false;
    await acordarMotorConServidor(datos);
    expect(pedidos).toHaveLength(0);
    expect(tel.elegidos).toEqual([]);
  });

  it('sin sesión no pregunta, y queda en «no»', async () => {
    await acordarMotorConServidor({ ...datos, token: null });
    expect(pedidos).toHaveLength(0);
    expect(tel.elegidos).toEqual([false]);
  });

  it('con el módulo a medias no lanza', async () => {
    tel.rompe = true;
    await expect(acordarMotorConServidor(datos)).resolves.toBeUndefined();
  });
});
