import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-MOTOR-UNICO (30 dic 2026; todos los países · Driver Android). El motor nativo es para todos: lo que
 * revisa la tienda es lo que se usa. Driver lo toma solo, sin preguntarle a ningún servidor, y nunca en
 * medio de un viaje.
 */
const tel = vi.hoisted(() => ({
  enElPaquete: true,
  elegidos: [] as boolean[],
  rompe: false,
  /** El servicio nativo ya está corriendo (Driver se reabre con el conductor en línea). */
  vivo: false,
  burbuja: null as unknown,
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
    burbuja: () => {
      if (tel.rompe) throw new Error('módulo a medias');
      return tel.burbuja;
    },
    pedirPermisoBurbuja: () => {
      throw new Error('módulo a medias');
    },
    ofertaEnBurbuja: () => {
      throw new Error('módulo a medias');
    },
  },
}));

import {
  estadoBurbuja,
  ofertaEnBurbuja,
  pedirPermisoBurbuja,
  tomarMotorNativo,
} from './motorNativo';

const red = vi.fn();
const datos = { enViaje: false };

beforeEach(() => {
  tel.enElPaquete = true;
  tel.elegidos = [];
  tel.rompe = false;
  tel.vivo = false;
  red.mockReset();
  vi.stubGlobal('fetch', red);
});
afterEach(() => vi.unstubAllGlobals());

describe('C-MOTOR-UNICO · Driver toma el motor nativo sin interruptores', () => {
  it('lo toma siempre, sin gastar una petición: ni sin internet ni con el servidor caído se queda sin él', async () => {
    red.mockRejectedValue(new TypeError('Network request failed'));
    await tomarMotorNativo(datos);
    expect(tel.elegidos).toEqual([true]);
    expect(red).not.toHaveBeenCalled();
  });

  it('si ya lo tiene no toca nada: ni espera ni lo vuelve a elegir', async () => {
    tel.vivo = true;
    const preparar = vi.fn(async () => true);
    await tomarMotorNativo({ ...datos, preparar });
    expect(preparar).not.toHaveBeenCalled();
    expect(tel.elegidos).toEqual([]);
  });

  it('en viaje no cambia nada', async () => {
    await tomarMotorNativo({ enViaje: true });
    expect(tel.elegidos).toEqual([]);
  });

  it('sin el motor en el paquete no hace nada', async () => {
    tel.enElPaquete = false;
    await tomarMotorNativo(datos);
    expect(tel.elegidos).toEqual([]);
  });

  it('espera a que el anterior termine, y si algo cambió durante la espera no lo toma', async () => {
    await tomarMotorNativo({ ...datos, preparar: async () => false });
    await tomarMotorNativo({ ...datos, preparar: async () => true, vigente: () => false });
    expect(tel.elegidos).toEqual([]);
    await tomarMotorNativo({ ...datos, preparar: async () => true, vigente: () => true });
    expect(tel.elegidos).toEqual([true]);
  });

  it('con el módulo a medias no lanza', async () => {
    tel.rompe = true;
    await expect(tomarMotorNativo(datos)).resolves.toBeUndefined();
  });
});

describe('C-BURBUJA-DRIVER · el puente nunca tumba Driver', () => {
  it('solo pasa los estados que conoce; un módulo a medias (o viejo) es «fuera del experimento»', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const [dice, espera] of [
      ['sin_permiso', 'sin_permiso'],
      ['control', 'control'],
      [null, null],
      ['otra cosa', null],
    ]) {
      tel.burbuja = dice;
      expect(estadoBurbuja()).toBe(espera);
    }
    tel.rompe = true;
    expect(estadoBurbuja()).toBeNull();
    expect(pedirPermisoBurbuja()).toBe(false);
    expect(() => ofertaEnBurbuja()).not.toThrow();
    vi.restoreAllMocks();
  });
});
