// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RECHAZO-NO-SE-PIERDE (23 dic 2026, dictamen del dueño de app-driver) — todos los países. El
 * servidor rechazaba un paso guardado y el conductor no se enteraba: con la app detrás el mensaje se
 * tiraba, y de dos viajes solo se decía uno. Quedaba «Viaje terminado» de un viaje que seguía abierto.
 */
const h = vi.hoisted(() => ({ disco: new Map<string, string>() }));
vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@tumbite/movil', () => ({
  almacenTelefono: {
    leer: (k: string) => Promise.resolve(h.disco.get(k) ?? null),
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
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, () => undefined),
    );
    await act(async () => undefined);
    expect(result.current.devuelto).toMatchObject({ operacionId: 'op-1', mensaje: 'No: op-1' });
  });

  it('con la app abierta y el envío de fondo, el aviso sale sin volver a abrirla', async () => {
    const { result } = renderHook(() =>
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, () => undefined),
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
      m.useFilaSinSenal({ pedir: rechaza(), subirFoto: sinFoto } as never, () => undefined),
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
    await m.anotarDevueltos([{ ...d }]);
    expect(await m.leerDevueltos()).toHaveLength(1);
  });
});
