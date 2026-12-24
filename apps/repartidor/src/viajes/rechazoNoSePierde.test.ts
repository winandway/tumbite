// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RECHAZO-NO-SE-PIERDE (23 dic 2026, dictamen del dueño de app-driver) — todos los países. El
 * servidor rechazaba un paso guardado y el conductor no se enteraba: con la app detrás el mensaje se
 * tiraba, y de dos viajes solo se decía uno. Quedaba «Viaje terminado» de un viaje que seguía abierto.
 */
const h = vi.hoisted(() => ({
  disco: new Map<string, string>(),
  leer: null as null | (() => Promise<string | null>),
}));
vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@tumbite/movil', () => ({
  almacenTelefono: {
    leer: (k: string) => (h.leer ? h.leer() : Promise.resolve(h.disco.get(k) ?? null)),
    guardar: (k: string, v: string) => Promise.resolve(void h.disco.set(k, v)),
    borrar: (k: string) => Promise.resolve(void h.disco.delete(k)),
  },
}));

type Modulo = typeof import('./pasosSinSenal');
let m: Modulo;
const abrirApp = async () => {
  vi.resetModules();
  m = await import('./pasosSinSenal');
};
const paso = (operacionId: string, nombre: 'llegue' | 'terminar') => ({
  operacionId,
  paso: nombre,
  cuerpo: {},
  clave: `clave-${operacionId}-${nombre}`,
  hechoEn: Date.now(),
  lectura: null,
});
const rechaza = () =>
  vi.fn((_m: string, ruta: string) =>
    Promise.reject(Object.assign(new Error(`No: ${ruta.split('/')[4]}`), { estado: 409 })),
  );
const sinFoto = () => Promise.reject(new Error('sin foto'));

beforeEach(async () => {
  h.disco.clear();
  h.leer = null;
  await abrirApp();
});
afterEach(cleanup);

describe('C-RECHAZO-NO-SE-PIERDE', () => {
  it('con la app detrás, el rechazo queda guardado aunque el teléfono cierre la app', async () => {
    await m.guardarPaso(paso('op-1', 'terminar'));
    await m.vaciarFilaDesdeFondo({ pedir: rechaza() } as never);
    expect(await m.leerFila()).toEqual([]);
    await abrirApp();
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, 'ana', () => undefined),
    );
    await act(async () => undefined);
    expect(result.current.devuelto).toMatchObject({ operacionId: 'op-1', mensaje: 'No: op-1' });
  });

  it('con la app abierta y el envío de fondo, el aviso sale sin volver a abrirla', async () => {
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, 'ana', () => undefined),
    );
    await m.guardarPaso(paso('op-1', 'llegue'));
    await act(async () => {
      await m.vaciarFilaDesdeFondo({ pedir: rechaza() } as never);
    });
    expect(result.current.devuelto?.mensaje).toBe('No: op-1');
  });

  it('los de dos viajes se dicen uno detrás del otro, y cada uno se va solo cuando se lee', async () => {
    await m.guardarPaso(paso('op-viejo', 'terminar'));
    await m.guardarPaso(paso('op-1', 'llegue'));
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, 'ana', () => undefined),
    );
    await act(() => result.current.sincronizar());
    const primero = result.current.devuelto;
    expect(primero?.mensaje).toBe('No: op-1');
    // Un paso nuevo no borra lo que todavía no leyó, ni le repite el aviso que tiene delante.
    const nueva = await m.guardarPaso(paso('op-1', 'terminar'));
    await act(async () => result.current.alGuardar(nueva));
    expect(result.current.devuelto).toBe(primero);
    await act(async () => {
      result.current.cerrarAviso();
      result.current.cerrarAviso();
    });
    expect(result.current.devuelto?.mensaje).toBe('No: op-viejo');
    await act(async () => result.current.cerrarAviso());
    expect(result.current.devuelto).toBeNull();
    await abrirApp();
    expect(await m.leerDevueltos()).toEqual([]);
  });

  it('el mismo rechazo no se anota dos veces', async () => {
    const d = { paso: 'terminar' as const, operacionId: 'op-1', mensaje: 'No' };
    await m.anotarDevueltos([d]);
    const [viejo] = await m.leerDevueltos();
    await m.anotarDevueltos([{ ...d, mensaje: 'Otra vez no' }]);
    // El segundo rechazo toma el lugar del primero: es otro objeto y el inicio suelta el cierre otra vez.
    const lista = await m.leerDevueltos();
    expect(lista.map((q) => q.mensaje)).toEqual(['Otra vez no']);
    expect(lista[0]).not.toBe(viejo);
  });

  it('dos rechazos anotados en el mismo instante quedan los dos', async () => {
    const d = (operacionId: string) => ({ paso: 'terminar' as const, operacionId, mensaje: 'No' });
    await Promise.all([m.anotarDevueltos([d('op-1')]), m.anotarDevueltos([d('op-2')])]);
    expect(await m.leerDevueltos()).toHaveLength(2);
  });

  it('si el teléfono no contesta al leer los avisos, no los da por borrados', async () => {
    vi.useFakeTimers();
    try {
      await m.anotarDevueltos([{ paso: 'terminar', operacionId: 'op-1', mensaje: 'No' }]);
      await abrirApp();
      h.leer = () => new Promise(() => undefined);
      const nuevo = m
        .anotarDevueltos([{ paso: 'llegue', operacionId: 'op-2', mensaje: 'No' }])
        .catch(() => 'sin leer');
      await vi.advanceTimersByTimeAsync(m.TOPE_GUARDAR_MS * 3);
      expect(await nuevo).toBe('sin leer');
      h.leer = null;
      expect((await m.leerDevueltos()).map((d) => d.operacionId)).toEqual(['op-1']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('dos conductores en el mismo teléfono: lo de uno no sale ni se le dice al otro', async () => {
    const abrir = (cuenta: string, pedir: unknown) =>
      renderHook(() =>
        m.useFilaSinSenal({ pedir, subirFoto: sinFoto } as never, cuenta, () => undefined),
      );
    const deAna = abrir('ana', rechaza());
    await act(async () => undefined);
    await m.guardarPaso(paso('op-rechazado', 'terminar'));
    await act(() => deAna.result.current.sincronizar());
    await m.guardarPaso(paso('op-pendiente', 'terminar'));
    deAna.unmount();

    const pedir = vi.fn(() => Promise.resolve({}));
    const deLuis = abrir('luis', pedir);
    await act(async () => undefined);
    await act(() => deLuis.result.current.sincronizar());
    expect(pedir).not.toHaveBeenCalled();
    expect(deLuis.result.current.fila).toEqual([]);
    expect(deLuis.result.current.devuelto).toBeNull();
    deLuis.unmount();

    // Ana vuelve a entrar: su paso sigue guardado, sale, y su aviso la espera.
    const otraVez = abrir('ana', pedir);
    await act(async () => undefined);
    expect(otraVez.result.current.devuelto?.operacionId).toBe('op-rechazado');
    await act(() => otraVez.result.current.sincronizar());
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('la tarea de fondo tampoco manda lo de otra cuenta después de reiniciarse la app', async () => {
    const pedir = vi.fn(() => Promise.resolve({}));
    const abrir = (cuenta: string) =>
      renderHook(() =>
        m.useFilaSinSenal({ pedir, subirFoto: sinFoto } as never, cuenta, () => undefined),
      );
    abrir('ana');
    await act(async () => undefined);
    await m.guardarPaso(paso('op-1', 'terminar'));
    cleanup();
    abrir('luis');
    await act(async () => undefined);
    cleanup();
    await abrirApp();
    await m.vaciarFilaDesdeFondo({ pedir } as never);
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe('C-DRIVER-REINICIO · viaje guardado al volver a abrir', () => {
  it.each([0, 408, 429, 500, 503])('el fallo %i no borra el viaje al reabrir', async (estado) => {
    const viaje = { id: 'op-1', estado: 'en_curso' };
    await m.guardarViajeLocal(viaje);
    await abrirApp();
    const error = Object.assign(new Error('temporal'), { estado });
    const cargar = async () => {
      const r = await Promise.reject(error).catch(m.falloConsultaViaje);
      await m.guardarViajeLocal(r.operacion);
    };
    expect(m.falloConsultaViaje).toBeTypeOf('function');
    await expect(cargar()).rejects.toBe(error);
    await abrirApp();
    expect(await m.leerViajeLocal()).toEqual(viaje);
    await m.guardarViajeLocal(null);
    await abrirApp();
    expect(await m.leerViajeLocal()).toBeNull();
  });
});
